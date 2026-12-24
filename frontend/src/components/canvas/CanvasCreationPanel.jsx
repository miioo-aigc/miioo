/**
 * @file CanvasCreationPanel.jsx
 * @structure-index
 * CanvasCreationPanel L28：公共创作皮肤、提示词、参考栏与发送动作。
 * 2026-11-04：文本节点有上游参考时显示参考栏，保留文本输入及发送逻辑，不展示自身正文。
 * 2026-10-19：图片与视频参考卡片点击复用创作编辑器的光标引用插入。
 * 2026-09-29：图片与视频复用创作页占位提示及素材引用编辑器。
 * 2026-09-28：中文组词保留本地草稿，确认后同步；隔离画布键盘事件。
 * 2026-09-28：音频委托独立高级编辑组件，草稿由外壳持有。
 * 2026-09-28：视频支持三类参考素材，首尾帧发送仅携带前两槽图片。
 * 2026-09-28：媒体底栏替换占位，发送回调携带当前参数，未接入实际生成。
 * 2026-09-28：输入框点击不冒泡触发节点延迟选中；仅结果生成中阻止重复写入。

 * 2026-10-23：模型目录仅采用服务器可用项，失败/空目录暂停提交并保留草稿。
 * 当前定义定位：CanvasCreationPanel L28。
 */
import { useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import CanvasPromptDialog from './CanvasPromptDialog';
import CanvasMediaControls from './CanvasMediaControls';
import { ComposerSurface, Select, IconButton } from '../ui';
import { getCanvasTextModelValue } from './CanvasTextModels';
import CreationSendButton from '../creation/CreationSendButton';
import CanvasReferenceBar from './CanvasReferenceBar';
import CanvasAudioCreationPanel from './CanvasAudioCreationPanel';
import CanvasMediaPromptEditor from './CanvasMediaPromptEditor';
import { getCanvasVideoPromptPlaceholder } from './CanvasVideoModels';
import { getCanvasPromptFiles } from './CanvasPromptReferences';
import { checkCanvasReferences } from './CanvasReferenceChecks';

function ExamplePanel(props) {
  const { previewData: data, references = [] } = props;
  const { previewParams = {}, previewReferences = [] } = data;
  const items = [...references, ...previewReferences.filter(item => !references.some(ref =>
    (item.nodeId && item.nodeId === ref.nodeId) || (item.asset && item.asset.asset_id === ref.asset?.asset_id)))];
  const model = data.model || '示例模型';
  const mode = previewParams.generationMode || previewParams.mode;
  const modes = { video_edit: '视频编辑', image_to_video: '图生视频', text_to_video: '文生视频', first_last_frame: '首尾帧', reference: '参考生成' };
  const duration = previewParams.duration;
  const details = [data.model, previewParams.ratio || previewParams.aspectRatio,
    previewParams.resolution || previewParams.size, previewParams.quality,
    mode && (Object.hasOwn(modes, mode) ? modes[mode] : mode),
    duration != null && (Number(duration) === -1 ? '自适应' : `${duration}秒`),
    previewParams.voiceName, previewParams.speed != null && `${previewParams.speed}倍速`,
    previewParams.pitch != null && `音调 ${previewParams.pitch}`].filter(Boolean);
  const options = [{ value: model, label: model }];
  const controls = { ...props.mediaControls, ...previewParams, model, options, loading: false, error: null,
    videoRatio: previewParams.ratio, videoResolution: previewParams.resolution, videoDuration: previewParams.duration };
  return <>
    <AccountPanel {...props} model={model} modelState={{ options }} mediaControls={controls}
      references={items.map((item, slot) => ({ type: item.asset?.asset_type || 'text', slot, ...item }))} />
    {details.length > 0 && <div className="nodrag nopan absolute left-0 top-full mt-2 max-w-full break-words rounded-lg bg-[#232323] px-3 py-2 text-xs text-white/80">
      {details.join(' · ')}
    </div>}
  </>;
}

export default function CanvasCreationPanel(props) {
  if (props.previewData) return <ExamplePanel {...props} />;
  return <AccountPanel {...props} />;
}

function AccountPanel({ onGuestLogin, nodeId, nodeType, prompt = '', promptSnapshot, references = [], model = '', modelState = { options: [], loading: false }, generating = false, generationError = '', generationBlockedReason = '', mediaControls, audioDraft, onAudioDraftChange, onModelChange, onPromptChange, onGenerate, onAddReference, onRemoveReference, expanded = false, onExpandedChange }) {
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(prompt);
  const [lastPrompt, setLastPrompt] = useState(prompt);
  const [composing, setComposing] = useState(false);
  const composingRef = useRef(false);
  const mediaSnapshotRef = useRef(promptSnapshot);
  const mediaEditorRef = useRef(null);
  // 外部导入仍同步到编辑器，输入法组词期间不覆盖本地文字。
  if (lastPrompt !== prompt && !composing) {
    setLastPrompt(prompt);
    setDraft(prompt);
  }
  if (nodeType === 'audio') {
    const audioPanel = <CanvasAudioCreationPanel onGuestLogin={onGuestLogin} nodeId={nodeId} prompt={prompt} promptSnapshot={promptSnapshot} controls={mediaControls} draft={audioDraft} onDraftChange={onAudioDraftChange} onPromptChange={onPromptChange} onGenerate={onGenerate} expanded={expanded} onExpandedChange={onExpandedChange} />;
    return expanded ? <CanvasPromptDialog onClose={() => onExpandedChange?.(false)}>{audioPanel}</CanvasPromptDialog> : audioPanel;
  }
  const textNode = nodeType === 'text';
  const selectedModel = getCanvasTextModelValue(modelState.options, model);
  const c = mediaControls;
  const modelAvailable = textNode
    ? !modelState.loading && modelState.options.some(option => option.value === selectedModel)
    : !c?.loading && c?.options.some(option => option.value === c.model);
  const placeholder = nodeType === 'video'
    ? getCanvasVideoPromptPlaceholder(c?.model, c?.refMode)
    : nodeType === 'audio' ? '输入文字，生成音频' : '描述你想要创作的内容';
  const mediaParams = nodeType === 'image' ? { ratio: c?.ratio, resolution: c?.resolution, count: c?.count }
    : nodeType === 'video' ? { ratio: c?.videoRatio, resolution: c?.videoResolution, duration: c?.videoDuration, refMode: c?.refMode, soundEnabled: c?.soundEnabled }
      : { speed: c?.dubbingSpeed, pitch: c?.dubbingPitch, volume: c?.dubbingVolume };

  const mediaNode = nodeType === 'image' || nodeType === 'video';
  const checkedReferences = mediaNode ? checkCanvasReferences(references, nodeType, c) : references;
  const blocked = mediaNode && checkedReferences.find(reference => reference.reason)?.reason;
  const hasReferences = mediaNode || (textNode && references.length > 0);
  const referenceMode = nodeType === 'video' ? c?.refMode : 'all';
  const activeReferences = referenceMode === 'text_to_video'
    ? []
    : referenceMode === 'first_frame'
      ? references.filter((reference) => reference.type === 'text' || (reference.slot < 1 && reference.asset?.asset_type === 'image'))
    : referenceMode === 'start_end'
      ? references.filter((reference) => reference.type === 'text' || (reference.slot < 2 && reference.asset?.asset_type === 'image'))
      : references;
  const send = (snapshot = mediaSnapshotRef.current) => {
    if (onGuestLogin) return onGuestLogin();
    if (blocked || generating || submitting || composingRef.current || !modelAvailable) return;
    setSubmitError('');
    if (expanded) setSubmitting(true);
    onGenerate?.({ nodeId, prompt: mediaNode ? snapshot?.requestText ?? draft : draft,
      ...(expanded ? { onAccepted: () => { setSubmitting(false); onExpandedChange?.(false); }, onRejected: (message) => { setSubmitting(false); setSubmitError(message); } } : {}),
      references: activeReferences, model: textNode ? selectedModel : (nodeType === 'video' ? c.requestModel : c.imageModelRef),
      ...(!textNode ? { promptHTML: snapshot?.html, params: mediaParams, imageReferenceLimit: c?.imageReferenceLimit,
        capabilities: c?.videoCapabilities, generationMode: c?.refMode } : {}),
    });
  };
  const videoTextMode = nodeType === 'video' && referenceMode === 'text_to_video';
  const panel = <section className="canvas-creation-panel nodrag nowheel" data-expanded={expanded} data-references={hasReferences} data-video-text-mode={videoTextMode && !references.some((reference) => reference.type === 'text')} aria-label="节点创作输入" onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
    {mediaNode && !expanded && <div className="canvas-creation-panel__expand">
      <IconButton aria-label="展开编辑" variant="link"
        className="canvas-creation-panel__expand-button" onClick={() => onExpandedChange?.(true)}>
        <Maximize2 size={18} strokeWidth={1.5} />
      </IconButton>
    </div>}
    <ComposerSurface width="100%" focused={focused} beamActive={!expanded} toolbar={<>
      {textNode ? <Select
        value={selectedModel}
        displayValue={modelState.options.find((option) => option.value === selectedModel)?.label || (modelState.error ? '模型加载失败' : '暂无可用文本模型')}
        options={modelState.options}
        loading={modelState.loading}
        width="200px"
        menuPlacement="up"
        menuAriaLabel="文本模型"
        onChange={onModelChange}
      /> : <CanvasMediaControls nodeType={nodeType} controls={mediaControls} />}
      <div className="canvas-creation-panel__actions" title={blocked || undefined}>
        <CreationSendButton onClick={() => send()} disabled={!onGuestLogin && (Boolean(blocked) || generating || submitting || !modelAvailable)} />
      </div>
    </>}>
      {hasReferences && <CanvasReferenceBar nodeType={nodeType} references={checkedReferences} mode={referenceMode} collapsed={videoTextMode} onAdd={onAddReference} onRemove={onRemoveReference}
        insertableIds={getCanvasPromptFiles(activeReferences, nodeType, referenceMode).map((file) => file._uid)}
        onInsert={(id) => mediaEditorRef.current?.insertReference(id)} />}
      {mediaNode ? <CanvasMediaPromptEditor
        ref={mediaEditorRef}
        nodeType={nodeType} mode={referenceMode} references={activeReferences}
        model={c?.model} capabilities={c?.videoCapabilities}
        placeholder={nodeType === 'video' ? placeholder : undefined}
        prompt={prompt} snapshot={promptSnapshot} composingRef={composingRef}
        onFocusChange={setFocused} onSend={send}
        onChange={(snapshot) => {
          mediaSnapshotRef.current = snapshot;
          setDraft(snapshot.requestText);
          onPromptChange?.(snapshot.requestText, snapshot);
        }}
      /> : <textarea
        className="composer-surface__editor canvas-creation-panel__editor"
        aria-label="创作描述"
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          if (!composingRef.current) onPromptChange?.(event.target.value);
        }}
        onCompositionStart={() => { composingRef.current = true; setComposing(true); }}
        onCompositionEnd={(event) => {
          composingRef.current = false;
          setComposing(false);
          setDraft(event.currentTarget.value);
          onPromptChange?.(event.currentTarget.value);
        }}
        onKeyDown={(event) => event.stopPropagation()}
        onKeyUp={(event) => event.stopPropagation()}
        onFocus={() => setFocused(true)}
        onBlur={(event) => {
          setFocused(false);
          composingRef.current = false;
          setComposing(false);
          onPromptChange?.(event.currentTarget.value);
        }}
        placeholder={placeholder}
        rows={2}
      />}
    </ComposerSurface>
    {(submitError || generationError || generationBlockedReason) && <p role="alert" className="text-[12px] text-text-danger">{submitError || generationError || generationBlockedReason}</p>}
  </section>;
  return expanded ? <CanvasPromptDialog onClose={() => onExpandedChange?.(false)}>{panel}</CanvasPromptDialog> : panel;
}
