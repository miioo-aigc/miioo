/**
 * 音频节点高级创作编排：复用配音编辑器、音色和工具栏。
 * 草稿由常驻节点外壳持有；这里只管理菜单、焦点及编辑器 DOM，不调用生成接口。
 * 2026-09-28 底栏分为参数行与高级操作行，发送按钮位于第二行右侧。
 * 2026-09-28 发送先补选音色，再校验台词；确认音色不自动发送。

 * 2026-10-23：模型目录仅采用服务器可用项，失败/空目录暂停提交并保留草稿。
 * 当前定义定位：CanvasAudioCreationPanel L24。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, ComposerSurface } from '../ui';
import CreationPromptEditor from '../creation/CreationPromptEditor';
import CreationDubbingAdvancedToolbar from '../creation/CreationDubbingAdvancedToolbar';
import { CreationDubbingParams } from '../creation/CreationInputSurface';
import DubbingVoiceModal from '../creation/CreationDubbingVoiceModal';
import CreationSendButton from '../creation/CreationSendButton';
import { useCreationPromptInteraction } from '../creation/useCreationPromptInteraction';
import { DEFAULT_DUBBING_EFFECTS } from '../creation/CreationDubbingEffectsDefaults';
import { dubbingSubmission } from '../../utils/dubbingSubmission';
import CanvasMediaControls from './CanvasMediaControls';
import { readCreationDocumentText } from '../creation/CreationDocumentTextReader';
import { showGlobalToast } from '../../stores/toastStore';
import { serializeCanvasPromptHtml } from './CanvasPromptSnapshot';

const NO_FILES = [];

export default function CanvasAudioCreationPanel({ onGuestLogin, nodeId, prompt = '', promptSnapshot, controls, draft, onDraftChange, onPromptChange, onGenerate, expanded = false, onExpandedChange }) {
  const [voiceOpen, setVoiceOpen] = useState(false);
  const paramsExpanded = expanded;
  const [feedback, setFeedback] = useState('');
  const [hasText, setHasText] = useState(Boolean(prompt.trim()));
  const [characterCount, setCharacterCount] = useState(prompt.length);
  const [prefillData] = useState(() => ({ prompt, promptHTML: promptSnapshot?.html ?? draft?.snapshot?.html }));
  const lastRequestTextRef = useRef(prompt);
  const lastHtmlRef = useRef(promptSnapshot?.html ?? draft?.snapshot?.html);
  const showToast = useCallback((_type, message) => setFeedback(message), []);
  const editor = useCreationPromptInteraction({
    files: NO_FILES, genType: 'dubbing', dubbingAdvancedEnabled: true,
    prefillVersion: 1,
    prefillData,
    showToast,
    handleFileSelect: () => setFeedback('音频创作输入区仅支持文字，请通过音色按钮选择音色'),
    snapshotHtmlSerializer: serializeCanvasPromptHtml,
  });
  const { editorRef, getPromptSnapshot } = editor;
  const effects = draft?.effects ?? DEFAULT_DUBBING_EFFECTS;
  const voice = draft?.voice;
  const latest = useRef(null);
  useEffect(() => { latest.current = { onDraftChange, onPromptChange }; });

  const syncDraft = useCallback(() => {
    const snapshot = getPromptSnapshot();
    setHasText(Boolean(snapshot.requestText?.trim()));
    setCharacterCount((snapshot.text ?? '').length);
    latest.current.onDraftChange((current) => current?.snapshot?.html === snapshot.html
      ? current : { ...current, snapshot });
    if (lastRequestTextRef.current !== snapshot.requestText || lastHtmlRef.current !== snapshot.html) {
      lastRequestTextRef.current = snapshot.requestText;
      lastHtmlRef.current = snapshot.html;
      latest.current.onPromptChange?.(snapshot.requestText, snapshot);
    }
  }, [getPromptSnapshot]);

  useEffect(() => {
    const element = editorRef.current;
    const observer = new MutationObserver(syncDraft);
    observer.observe(element, { childList: true, subtree: true, characterData: true });
    let active = true;
    // 预填发生在订阅之前，首次读取等待本轮编辑器 DOM 初始化结束。
    queueMicrotask(() => { if (active) syncDraft(); });
    return () => { active = false; observer.disconnect(); };
  }, [editorRef, syncDraft]);

  const updateEffects = (patch) => onDraftChange((current) => ({ ...current, effects: { ...effects, ...patch } }));
  const modelAvailable = !controls.loading && controls.options.some(option => option.value === controls.model);
  const send = () => {
    if (onGuestLogin) return onGuestLogin();
    if (!modelAvailable) return;
    setFeedback('');
    if (!voice?.id) { setVoiceOpen(true); return; }
    const snapshot = getPromptSnapshot();
    if (!snapshot.requestText?.trim()) { showGlobalToast('warning', '请先输入台词'); return; }
    if (!controls.model) { setFeedback('请先选择模型'); return; }
    const caps = controls.capabilities?.[controls.model];
    const submission = dubbingSubmission(snapshot.requestText, caps?.supported_emotions, [], caps?.supportsSegmentedSynthesis);
    if (submission.warning) { showGlobalToast('warning', submission.warning); return; }
    onGenerate?.({ nodeId, prompt: submission.text, displayPrompt: snapshot.requestText, model: controls.model,
      onAccepted: expanded ? () => onExpandedChange?.(false) : undefined, params: {
      speed: controls.dubbingSpeed, pitch: controls.dubbingPitch, volume: controls.dubbingVolume,
      ...(submission.segments && { segments: submission.segments }),
      ...(submission.emotion && { emotion: submission.emotion }),
      voiceId: voice.id, voiceRef: voice.voiceRef || voice.voice_ref || voice.id, voiceName: voice.name, voiceSource: voice.source,
      advancedEnabled: true, effects,
    } });
  };
  // 节点输入框有 inverse-zoom，不能直接除以画布 zoom；使用实际 DOM 缩放。
  const localPosition = (position) => {
    if (!position) return position;
    const scale = position.scale || 1;
    return { top: position.top / scale, left: position.left / scale };
  };

  return <section className="canvas-creation-panel canvas-audio-creation-panel nodrag nowheel" aria-label="音频节点创作输入" onKeyDown={(event) => event.stopPropagation()}>
    <ComposerSurface width="100%" focused={editor.focused} beamActive={!expanded} toolbar={<>
      {paramsExpanded && <div className="canvas-audio-creation-panel__advanced-row">
        <CreationDubbingAdvancedToolbar
          section="actions"
          onDocumentSelect={async (file) => {
            try {
              const text = await readCreationDocumentText(file);
              editor.restoreContent({ text: text.slice(0, 3000) });
              syncDraft();
              if (text.length > 3000) setFeedback('文件正文超过 3000 字，已保留前 3000 字');
            } catch (error) { setFeedback(error.message || '文件正文读取失败'); }
          }}
          hasTextSelection={editor.hasTextSelection}
          onEmotionClick={editor.openEmotionMenu}
          onPauseClick={() => editor.openInlineMenu('pause')}
          onInterjectionClick={() => editor.openInlineMenu('interjection')}
          effects={effects}
          onEffectToneChange={(key, value) => updateEffects({ toneValues: { ...effects.toneValues, [key]: value } })}
          onEffectToggle={(selectedEffects) => updateEffects({ selectedEffects })}
        />
      </div>}
      <div className="canvas-audio-creation-panel__advanced-row">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', flex: 1, minWidth: 0 }}>
          <CanvasMediaControls nodeType="audio" controls={controls} showDubbingAdjust={false} />
          <CreationDubbingParams paramsExpanded={paramsExpanded} hideToggle={expanded} onParamsExpandedChange={(value) => { syncDraft(); onExpandedChange?.(value); }}
            speed={controls.dubbingSpeed} pitch={controls.dubbingPitch} volume={controls.dubbingVolume}
            onSpeedChange={controls.setDubbingSpeed} onPitchChange={controls.setDubbingPitch} onVolumeChange={controls.setDubbingVolume}
            promptCharacterCount={characterCount} effects={effects}
            effectsMenuControl={editor.effectsMenuControl}
            onEffectToneChange={(key, value) => updateEffects({ toneValues: { ...effects.toneValues, [key]: value } })}
            onEffectToggle={(selectedEffects) => updateEffects({ selectedEffects })} />
        </div>
        <CreationSendButton onClick={send} disabled={!onGuestLogin && !modelAvailable} />
      </div>
    </>}>
      {expanded && <div style={{ height: '32px', paddingRight: '44px', flexShrink: 0 }}>
        <Button variant="secondary" className="!shadow-none"
          style={{ height: '32px', paddingLeft: '16px', paddingRight: '16px', cursor: 'pointer' }}
          contentClassName={voice?.id ? '!text-[14px] !text-[#FFFFFFCC]' : '!text-[12px] !text-brand-main'}
          onClick={() => setVoiceOpen(true)}>{voice?.name || '选择音色'}</Button>
      </div>}
      <CreationPromptEditor
        voiceWrapGap={12}
        lineHeight="22px" placeholderText="请输入要生成的文本内容"
        editorRef={editorRef} files={NO_FILES} genType="dubbing" dubbingAdvancedEnabled
        hasContent={hasText} allowDocumentUpload={false}
        onInput={() => { editor.handleInput(); syncDraft(); }}
        onBeforeInput={editor.handleBeforeInput} onPaste={editor.handlePaste}
        onKeyDown={(event) => editor.handleKeyDown(event, send)}
        onFocus={editor.handleEditorFocus} onBlur={() => { editor.handleEditorBlur(); syncDraft(); }}
        emotionMenuPosition={editor.emotionMenuPosition} emotionMenuSelectedEmotion={editor.emotionMenuSelectedEmotion}
        onEmotionSelect={editor.applyEmotion}
        pauseMenuPosition={localPosition(editor.pauseMenuPosition)} interjectionMenuPosition={localPosition(editor.interjectionMenuPosition)}
        onPauseSelect={(value) => editor.insertInlineTag(`#${value.replace('s', '')}#`, 'pause')}
        onPauseCustomInput={(value) => editor.insertInlineTag(`#${value}#`, 'pause')}
        onInterjectionSelect={(value) => editor.insertInlineTag(value, 'interjection')}
        voiceControl={expanded ? null : { selectionButton: true, voiceId: voice?.id, voiceName: voice?.name, onOpen: () => setVoiceOpen(true),
          onRemove: () => onDraftChange((current) => ({ ...current, voice: null })) }}
      />
    </ComposerSurface>
    {feedback && <div role="status" className="canvas-audio-creation-panel__feedback">{feedback}</div>}
    <DubbingVoiceModal open={voiceOpen} zIndex={expanded ? 1100 : 110} onClose={() => setVoiceOpen(false)} currentVoice={voice?.id} showToast={showToast}
      onConfirm={(id, name, _tab, source) => {
        onDraftChange((current) => ({ ...current, voice: { id, name, source } }));
        setVoiceOpen(false);
      }} />
  </section>;
}
