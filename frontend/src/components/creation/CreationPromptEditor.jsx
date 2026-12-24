/**
 * @file CreationPromptEditor.jsx
 * @description 创作输入区的提示词编辑与素材引用展示层。
 *
 * 组件只负责编辑器 DOM、占位提示和 @素材选择菜单；文件变更、生成请求、
 * 任务轮询与弹窗状态仍由 InputCard 通过 props 提供或处理。
 * 2026-09-21 基础文字样式接入 ComposerSurface，保留配音排版差异。
 * 2026-09-28 音色占位测量使用布局尺寸，兼容画布缩放和展开动画。
 * 2026-09-28 开放音色间距及空态标识，供画布修正空编辑器光标；默认间距不变。
 * 2026-09-29 showFileCards 允许画布复用编辑与引用菜单，参考素材栏由画布单独编排。
 * 2026-11-03 中文组字开始时隔离情绪句末光标，提交时修正浏览器保留的旧落点。
 * 2026-12-01 创作配音空输入时将光标定位到音色控件之后，画布复用方保持原有布局。
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import CreationDubbingEmotionMenu from './CreationDubbingEmotionMenu';
import CreationDubbingPauseMenu from './CreationDubbingPauseMenu';
import CreationDubbingInterjectionMenu from './CreationDubbingInterjectionMenu';
import { DubbingVoiceFileCard } from './CreationDubbingVoiceModal';
import { UploadPlaceholder } from './CreationUploadArea';
import { Button } from '../ui';

// 每行 24px 缩略图加上下各 8px，外框另含两侧内边距和边线。
const mentionMaxHeight = 40 * 5.5 + 10;

function useMentionPlacement(editorRef, menuRef, position, count) {
  useLayoutEffect(() => {
    const menu = menuRef?.current;
    const editor = editorRef.current;
    if (!count || !menu || !editor) return;

    function place() {
      const rect = editor.getBoundingClientRect();
      const selection = window.getSelection();
      const caret = selection?.rangeCount && editor.contains(selection.focusNode)
        ? selection.getRangeAt(0).getBoundingClientRect() : null;
      const bottom = caret?.height ? caret.bottom + 4 : rect.top + position.top;
      const top = caret?.height ? caret.top - 4 : bottom - 28;
      const edge = 8;
      const below = window.innerHeight - edge - bottom;
      const above = top - edge;
      const desired = Math.min(mentionMaxHeight, count * 40 + 10);
      const up = below < desired && above > below;
      const height = Math.max(0, Math.min(desired, up ? above : below, window.innerHeight - 2 * edge));
      const left = caret?.height ? caret.left : rect.left + position.left;
      menu.style.left = `${Math.max(edge, Math.min(left, window.innerWidth - edge - menu.offsetWidth))}px`;
      menu.style.top = `${Math.max(edge, Math.min(up ? top - height : bottom, window.innerHeight - edge - height))}px`;
      menu.style.maxHeight = `${height}px`;
    }

    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    const observer = new ResizeObserver(place);
    observer.observe(editor);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [editorRef, menuRef, position, count]);
}

function PromptPlaceholder({ genType, refMode, customText, dubbingAdvancedEnabled, disabled, onDocumentSelect, voiceWrapWidth = 0, allowDocumentUpload = true }) {
  const documentInputRef = useRef(null);
  const baseStyle = {
    position: 'absolute',
    top: 0,
    left: 0,
    pointerEvents: 'none',
    fontFamily: 'var(--composer-font)',
    fontSize: 'var(--composer-font-size)',
    lineHeight: 'var(--composer-line-height)',
    color: 'var(--composer-placeholder-color)',
    userSelect: 'none',
  };

  if (customText) return <span style={{ ...baseStyle, ...(genType === 'dubbing' && dubbingAdvancedEnabled ? { fontSize: '14px' } : {}), left: `${voiceWrapWidth}px`, maxWidth: `calc(100% - ${voiceWrapWidth}px)`, whiteSpace: 'pre-wrap' }}>{customText}</span>;

  if (genType === 'image') {
    return (
      <span style={{ ...baseStyle, display: 'flex', alignItems: 'center', gap: '4px' }}>
        <span>上传参考图，输入文字或</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', background: 'rgba(45,195,225,0.10)', color: '#2DC3E1', borderRadius: '6px', padding: '0 4px', fontSize: '14px', lineHeight: '18px', height: '18px', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.08)' }}>@</span>
        <span>主体，描述你想生成的图片</span>
      </span>
    );
  }

  if (genType === 'video' && refMode === 'all') {
    return (
      <span style={{ ...baseStyle, display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
        <span>可自由组合图、文、音频、视频等元素，通过</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', background: 'rgba(45,195,225,0.10)', color: '#2DC3E1', borderRadius: '6px', padding: '0 4px', fontSize: '14px', lineHeight: '18px', height: '18px', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.08)' }}>@</span>
        <span>绑定参考内容</span>
      </span>
    );
  }

  if (genType === 'dubbing' && dubbingAdvancedEnabled) {
    return (
      <span style={{ ...baseStyle, left: `${voiceWrapWidth}px`, maxWidth: `calc(100% - ${voiceWrapWidth}px)`, lineHeight: '150%', whiteSpace: 'pre-wrap' }}>
        请在此输入{allowDocumentUpload && <>或者
        <button
          type="button"
          disabled={disabled}
          onClick={() => documentInputRef.current?.click()}
          style={{ border: 0, padding: 0, background: 'transparent', color: '#2DC3E1', font: 'inherit', lineHeight: 'inherit', textDecoration: 'underline', textUnderlineOffset: '2px', cursor: disabled ? 'not-allowed' : 'pointer', pointerEvents: 'auto' }}
        >
          上传
        </button>
        </>}
        文字内容，生成您的精彩音频。<br />
        左下角支持添加情绪、停顿以及语气词，更多调整可以查看叠加效果器
        {allowDocumentUpload && <input
          ref={documentInputRef}
          type="file"
          accept=".pdf,.docx,.txt,.html"
          tabIndex={-1}
          aria-hidden="true"
          style={{ display: 'none' }}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) onDocumentSelect?.(file);
          }}
        />}
      </span>
    );
  }

  const text = genType === 'video' && refMode === 'frame'
    ? '输入文字，描述你想创作的画面内容'
    : genType === 'dubbing'
      ? '文字转语音'
      : '描述你想生成的内容';

  return <span style={baseStyle}>{text}</span>;
}

function CreationPromptEditor({
  editorRef,
  files,
  disabled,
  hasContent,
  genType,
  refMode,
  dubbingAdvancedEnabled,
  onDocumentSelect,
  onInput,
  onBeforeInput,
  onKeyDown,
  onPaste,
  onFocus,
  onBlur,
  renderFileCard,
  mentionOpen,
  mentionQuery,
  mentionPos,
  mentionMenuRef,
  mentionIndex,
  onMentionSelect,
  onMentionIndexChange,
  emotionMenuPosition,
  emotionMenuSelectedEmotion,
  onEmotionSelect,
  pauseMenuPosition,
  interjectionMenuPosition,
  onPauseSelect,
  onPauseCustomInput,
  onInterjectionSelect,
  voiceControl,
  allowDocumentUpload = true,
  voiceWrapGap: requestedVoiceWrapGap = 16,
  availableFiles,
  showFileCards = true,
  referenceRowRef,
  placeholderText,
  lineHeight,
}) {
  const usesAdvancedDubbingTypography = genType === 'dubbing' && dubbingAdvancedEnabled;
  // 扩大滚动区域上沿，容纳首行素材标签外悬的关闭按钮，保持文字起点和底边不变。
  const tagClearance = genType === 'image' || genType === 'video' ? 8 : 0;
  const [voiceButtonHovered, setVoiceButtonHovered] = useState(false);
  const [voiceButtonFocused, setVoiceButtonFocused] = useState(false);
  const voiceControlRef = useRef(null);
  const compositionBoundaryRef = useRef(null);
  const handleCompositionStart = () => {
    compositionBoundaryRef.current = null;
    if (!usesAdvancedDubbingTypography || disabled) return;
    const selection = window.getSelection();
    if (!selection?.isCollapsed || !selection.rangeCount) return;
    const range = selection.getRangeAt(0);
    const container = range.startContainer;
    const element = container.nodeType === Node.TEXT_NODE ? container.parentElement : container;
    const text = element.closest?.('[data-emotion-text]');
    const emotion = text?.closest('[data-emotion]');
    if (!emotion || !editorRef.current?.contains(emotion)) return;
    const tail = range.cloneRange();
    tail.selectNodeContents(text);
    tail.setStart(container, range.startOffset);
    if (tail.toString().length !== 0) return;
    const outside = document.createTextNode('');
    compositionBoundaryRef.current = { text, emotion, outside, length: text.textContent.length };
    emotion.after(outside);
    const next = document.createRange();
    next.setStart(outside, 0);
    next.collapse(true);
    selection.removeAllRanges();
    selection.addRange(next);
  };
  const handleCompositionEnd = () => {
    const boundary = compositionBoundaryRef.current;
    compositionBoundaryRef.current = null;
    if (!boundary) return;
    const { text, emotion, outside, length } = boundary;
    // 部分输入法已缓存原组字位置：只移出原正文之后的新增 DOM，不复制 event.data。
    if (editorRef.current?.contains(emotion) && text.textContent.length > length) {
      const walker = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
      let remaining = length;
      let node;
      while ((node = walker.nextNode())) {
        if (remaining <= node.textContent.length) break;
        remaining -= node.textContent.length;
      }
      if (node) {
        const suffix = document.createRange();
        suffix.selectNodeContents(text);
        suffix.setStart(node, remaining);
        const plain = document.createTextNode(suffix.toString());
        suffix.deleteContents();
        emotion.after(plain);
        const caret = document.createRange();
        caret.setStart(plain, plain.length);
        caret.collapse(true);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(caret);
        editorRef.current.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
      }
    }
    if (!outside.textContent) outside.remove();
  };
  const [voiceControlSize, setVoiceControlSize] = useState({ width: 0, height: 0 });
  const mentionFiles = (availableFiles ?? files).filter((file) => (
    mentionQuery === '' || file.name.toLowerCase().includes(mentionQuery.toLowerCase())
  ));
  useMentionPlacement(editorRef, mentionMenuRef, mentionPos, mentionOpen ? mentionFiles.length : 0);

  useEffect(() => {
    if (!mentionOpen || mentionFiles.length === 0) return;
    const menu = mentionMenuRef.current;
    const selectedItem = menu?.querySelector(`[data-mention-index="${mentionIndex}"]`);
    if (!menu || !selectedItem) return;

    const itemTop = selectedItem.offsetTop;
    const itemBottom = itemTop + selectedItem.offsetHeight;
    const visibleTop = menu.scrollTop + 4;
    const visibleBottom = menu.scrollTop + menu.clientHeight - 4;
    if (itemTop < visibleTop) {
      menu.scrollTop = Math.max(0, itemTop - 4);
    } else if (itemBottom > visibleBottom) {
      menu.scrollTop = itemBottom - menu.clientHeight + 4;
    }
  }, [mentionFiles.length, mentionIndex, mentionMenuRef, mentionOpen]);

  const measureVoiceControl = useCallback(() => {
    const element = voiceControlRef.current;
    if (!element) {
      setVoiceControlSize({ width: 0, height: 0 });
      return;
    }
    const nextSize = {
      width: element.offsetWidth,
      height: element.offsetHeight,
    };
    setVoiceControlSize((currentSize) => (
      currentSize.width === nextSize.width && currentSize.height === nextSize.height
        ? currentSize
        : nextSize
    ));
  }, []);

  useEffect(() => {
    const element = voiceControlRef.current;
    if (!voiceControl || !element) {
      setVoiceControlSize({ width: 0, height: 0 });
      return undefined;
    }

    measureVoiceControl();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measureVoiceControl);
    observer.observe(element);
    return () => observer.disconnect();
  }, [measureVoiceControl, voiceControl, voiceControl?.voiceId, voiceControl?.voiceName]);

  const voiceWrapGap = voiceControl ? requestedVoiceWrapGap : 0;
  const voiceWrapWidth = voiceControlSize.width + voiceWrapGap;
  const voiceWrapHeight = voiceControlSize.height;

  return (
    <>
      {showFileCards && files.length > 0 && (
        <div ref={referenceRowRef} className="pointer-events-none [&>*]:pointer-events-auto"
          style={{ position: 'absolute', left: 0, right: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: '8px', bottom: 'calc(100% + 24px)' }}>
          {files.map((file, index) => renderFileCard(file, index))}
        </div>
      )}
      <div style={{ flex: 1, alignSelf: 'stretch', position: 'relative', ...(lineHeight ? { '--composer-line-height': lineHeight } : {}) }}>
      {voiceControl && (
        <div ref={voiceControlRef} style={{ position: 'absolute', top: 0, left: 0, zIndex: 2, width: 'max-content', maxWidth: 'calc(100% - 16px)' }}>
          {voiceControl.voiceId && !voiceControl.selectionButton ? (
            <DubbingVoiceFileCard
              voiceName={voiceControl.voiceName}
              onRemove={voiceControl.onRemove}
              onOpenModal={voiceControl.onOpen}
            />
          ) : voiceControl.selectionButton ? (
            <Button
              variant="secondary"
              className="!shadow-none"
              disabled={disabled}
              onClick={voiceControl.onOpen}
              onMouseEnter={() => setVoiceButtonHovered(true)}
              onMouseLeave={() => setVoiceButtonHovered(false)}
              onFocus={() => setVoiceButtonFocused(true)}
              onBlur={() => setVoiceButtonFocused(false)}
              style={{
                height: '32px', paddingLeft: '16px', paddingRight: '16px', borderRadius: '8px',
                background: voiceButtonHovered && !disabled ? '#222222' : '#1D1E1E',
                border: '1px solid #FFFFFF14',
                outline: voiceButtonFocused ? '1px solid #2DC3E180' : '1px solid #00000080',
                cursor: disabled ? 'not-allowed' : 'pointer',
                transition: 'background 0.2s, border-color 0.2s, outline 0.2s',
              }}
              contentClassName={`!leading-[16px] ${voiceControl.voiceId ? '!text-[14px] !text-[#FFFFFFCC]' : '!text-[12px] !text-text-accent'}`}
            >
              {voiceControl.voiceId ? voiceControl.voiceName : '选择音色'}
            </Button>
          ) : (
            <UploadPlaceholder
              onDirectClick={voiceControl.onOpen}
              tooltip="选择音色"
              allowedExts={voiceControl.allowedExts}
              acceptAttr={voiceControl.acceptAttr}
              disabled={disabled}
            />
          )}
        </div>
      )}
      {!hasContent && <PromptPlaceholder genType={genType} refMode={refMode} customText={placeholderText} dubbingAdvancedEnabled={dubbingAdvancedEnabled} disabled={disabled} onDocumentSelect={onDocumentSelect} voiceWrapWidth={voiceWrapWidth} allowDocumentUpload={allowDocumentUpload} />}
      <div
        ref={editorRef}
        className={`composer-surface__editor${voiceControl ? ' creation-prompt-editor--voice-wrap' : ''}${voiceControl?.emptyCaretAfterControl ? ' creation-prompt-editor--empty-caret-after-voice' : ''}`}
        data-empty={!hasContent}
        contentEditable={!disabled}
        suppressContentEditableWarning
        style={{
          '--creation-voice-wrap-width': `${voiceWrapWidth}px`,
          '--creation-voice-wrap-height': `${voiceWrapHeight}px`,
          width: '100%',
          height: tagClearance ? `calc(100% + ${tagClearance}px)` : '100%',
          ...(tagClearance && { boxSizing: 'border-box', marginTop: -tagClearance, paddingTop: tagClearance }),
          ...(usesAdvancedDubbingTypography ? { fontSize: voiceControl?.selectionButton ? '14px' : '16px', lineHeight: lineHeight || (voiceControl?.selectionButton ? '18px' : '32px'), color: '#FFFFFFE6' } : {}),
          overflowY: 'auto',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          cursor: disabled ? 'not-allowed' : 'text',
        }}
        onInput={onInput}
        onCompositionStart={handleCompositionStart}
        onCompositionEnd={handleCompositionEnd}
        onBeforeInput={onBeforeInput}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        onFocus={onFocus}
        onBlur={onBlur}
      />
      {usesAdvancedDubbingTypography && (
        <CreationDubbingEmotionMenu
          position={emotionMenuPosition}
          selectedEmotion={emotionMenuSelectedEmotion}
          onSelect={onEmotionSelect}
        />
      )}
      {usesAdvancedDubbingTypography && pauseMenuPosition && (
        <div style={{ position: 'absolute', top: pauseMenuPosition.top, left: pauseMenuPosition.left, zIndex: 110 }}>
          <CreationDubbingPauseMenu onSelect={onPauseSelect} onCustomInput={onPauseCustomInput} />
        </div>
      )}
      {usesAdvancedDubbingTypography && interjectionMenuPosition && (
        <div style={{ position: 'absolute', top: interjectionMenuPosition.top, left: interjectionMenuPosition.left, zIndex: 110 }}>
          <CreationDubbingInterjectionMenu onSelect={onInterjectionSelect} />
        </div>
      )}
      {mentionOpen && mentionFiles.length > 0 && createPortal(
        <div ref={mentionMenuRef} className="nowheel nodrag nopan" style={{
          position: 'fixed',
          zIndex: 9999,
          boxSizing: 'border-box',
          width: '200px',
          maxWidth: 'calc(100vw - 16px)',
          maxHeight: mentionMaxHeight,
          overscrollBehavior: 'contain',
          overflowY: 'auto',
          borderRadius: '8px',
          boxShadow: '#00000066 0px 4px 16px',
          background: '#1D1E1E',
          border: '1px solid #FFFFFF0D',
          padding: '4px',
        }}>
          {mentionFiles.map((file, index) => (
            <div
              key={file.name + index}
              data-mention-index={index}
              onMouseDown={(event) => { event.preventDefault(); onMentionSelect(file); }}
              onMouseEnter={() => onMentionIndexChange(index)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 12px',
                borderRadius: '6px',
                background: index === mentionIndex ? '#FFFFFF0D' : 'transparent',
                cursor: 'pointer',
              }}
            >
              <div style={{
                width: '24px',
                height: '24px',
                borderRadius: '4px',
                flexShrink: 0,
                background: (file.previewUrl || file.url) ? 'transparent' : '#FFFFFF14',
                backgroundImage: (file.previewUrl || file.url) ? `url(${file.previewUrl || file.url})` : 'none',
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }} />
              <span style={{
                flex: 1,
                fontFamily: 'var(--composer-font)',
                fontSize: '14px',
                lineHeight: '18px',
                color: index === mentionIndex ? '#FFFFFF' : '#FFFFFF99',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}>
                {file.name}
              </span>
            </div>
          ))}
        </div>, document.body
      )}
      </div>
    </>
  );
}

export default CreationPromptEditor;
