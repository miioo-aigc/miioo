import { useLayoutEffect, useRef, useState } from 'react';
import { showGlobalToast } from '../../stores/toastStore';
import { mayShowEditPrompt } from '../../utils/MediaEditPolicy';
import CreationConversationPromptTags from './CreationConversationPromptTags';
import { renderDubbingPrompt } from './CreationDubbingPromptPreview';
import CreationTurnMenu from './CreationTurnMenu';
import { canDeleteTurn } from '../../api/CreationConversationAdapter';

/** Only clipped prompts expand; the overlay never changes the round's height. */
export default function CreationConversationPrompt({ turn, onDeleteTurn }) {
  const data = { ...turn, ...(turn.generation || {}), ...(turn.input || {}) };
  const text = mayShowEditPrompt(data) ? String(data.prompt || '') : '';
  const dubbing = data.genType === 'dubbing' || turn.mediaType === 'audio' || turn.cards?.some(card => card.type === 'audio');
  const content = dubbing ? renderDubbingPrompt(text) : text;
  const textRef = useRef(null);
  const [clipped, setClipped] = useState(false);
  useLayoutEffect(() => {
    const element = textRef.current;
    if (!element) return;
    const measure = () => setClipped(element.scrollHeight > element.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [text, dubbing]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      showGlobalToast('success', '提示词已复制');
    } catch {
      showGlobalToast('error', '复制失败，请重试');
    }
  };
  const copyButton = <button type="button" onClick={copy} style={{ font: 'inherit' }} className="relative ml-[12px] inline-block cursor-pointer whitespace-nowrap border-0 bg-transparent p-0 pl-[18px] align-baseline text-white/40 hover:text-white focus-visible:text-white">
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="absolute left-0 top-1/2 -translate-y-1/2">
      <path d="M4.333 4.144V2.604C4.333 2.086 4.753 1.667 5.271 1.667H13.396C13.914 1.667 14.333 2.086 14.333 2.604V10.729C14.333 11.247 13.914 11.667 13.396 11.667H11.839" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10.729 4.333H2.604C2.086 4.333 1.667 4.753 1.667 5.271V13.396C1.667 13.914 2.086 14.333 2.604 14.333H10.729C11.247 14.333 11.667 13.914 11.667 13.396V5.271C11.667 4.753 11.247 4.333 10.729 4.333Z" stroke="currentColor" strokeLinejoin="round" />
    </svg>
    复制
  </button>;
  const menu = onDeleteTurn && canDeleteTurn(turn) && <CreationTurnMenu turn={turn} onDelete={onDeleteTurn} />;
  const tools = <span className="inline-block whitespace-nowrap">{copyButton}{menu}</span>;
  if (!text.trim()) return <div className="flex items-center pt-[6px]"><CreationConversationPromptTags turn={turn} />{menu}</div>;
  return <div aria-label="提交的提示词" className="w-full max-w-[960px] text-font-size-14 text-text-primary">
    <div tabIndex={clipped ? 0 : undefined} className="group relative hover:z-[10] focus-within:z-[10]">
    <div ref={textRef} aria-hidden="true" className="invisible pointer-events-none absolute inset-x-0 top-[6px] line-clamp-3 whitespace-pre-wrap break-words text-justify">{content}</div>
    <div className={clipped ? 'pt-[6px] group-hover:invisible group-focus-within:invisible' : 'pt-[6px]'}>
      <div className={clipped ? "line-clamp-3 whitespace-pre-wrap break-words text-justify" : "whitespace-pre-wrap break-words text-justify"}>{content}{!clipped && tools}</div>
    </div>
    {clipped && <div className="invisible absolute inset-x-0 top-0 rounded-[12px] rounded-br-none bg-surface-content-area group-hover:visible group-focus-within:visible">
      <div className="max-h-[min(320px,40vh)] overflow-y-auto overscroll-contain rounded-[12px] rounded-br-none bg-white/[0.12] px-[16px] py-[12px]">
        <div className="whitespace-pre-wrap break-words text-justify">{content}{tools}</div>
      </div>
    </div>}
    </div>
    <CreationConversationPromptTags turn={turn} />
  </div>;
}
