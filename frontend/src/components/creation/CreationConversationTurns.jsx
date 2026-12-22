import { useLayoutEffect, useRef, useState } from 'react';
import RemoteReadStatus from '../feedback/RemoteReadStatus';
import DotsLoading from '../DotsLoading';
import { Button } from '../ui';
import { captureConversationScroll, restoreConversationScroll } from './CreationConversationScroll';
import { turnDateLabel } from './CreationConversationDate';
import CreationConversationPrompt from './CreationConversationPrompt';
import CreationConversationReferences from './CreationConversationReferences';

/** Remount on session change; preserve a visible round while prepending or resizing media. */
export default function CreationConversationTurns({ turns, loading, error, hasMore, onLoadMore, renderResults, bottomInset = 0, resolveTurnReferences, onDeleteTurn }) {
  const containerRef = useRef(null);
  const contentRef = useRef(null);
  const snapshotRef = useRef(null);
  const initialRef = useRef(true);
  const pendingRef = useRef(false);
  const [showReturnToBottom, setShowReturnToBottom] = useState(false);
  const updateBottomVisibility = () => {
    const container = containerRef.current;
    if (!container) return;
    const distance = container.scrollHeight - container.scrollTop - container.clientHeight;
    setShowReturnToBottom(distance > Math.max(320, container.clientHeight * 0.5));
  };
  const requestOlder = () => {
    if (!hasMore || loading || pendingRef.current || !onLoadMore || error) return;
    pendingRef.current = true;
    Promise.resolve(onLoadMore()).catch(() => {}).finally(() => { pendingRef.current = false; });
  };
  useLayoutEffect(() => {
    const container = containerRef.current;
    const previous = snapshotRef.current;
    const prepended = previous?.anchorId && turns.some((turn) => turn.id === previous.anchorId) && turns[0]?.id !== previous.firstId;
    restoreConversationScroll(container, prepended ? { ...previous, nearBottom: false } : previous, { initial: initialRef.current });
    if (turns.length || (!loading && !error)) initialRef.current = false;
    snapshotRef.current = { ...captureConversationScroll(container), firstId: turns[0]?.id };
    updateBottomVisibility();
    const observer = new ResizeObserver(() => {
      restoreConversationScroll(container, snapshotRef.current);
      updateBottomVisibility();
      snapshotRef.current = { ...captureConversationScroll(container), firstId: turns[0]?.id };
    });
    observer.observe(contentRef.current);
    observer.observe(container);
    return () => observer.disconnect();
  }, [turns, loading, error, bottomInset]);
  return <><div ref={containerRef} className="creation-conversation-scrollbar mt-[16px] min-h-0 flex-1 overflow-y-auto overscroll-contain px-[24px] [overflow-anchor:none]" aria-label="生成轮次"
    onScroll={() => {
      updateBottomVisibility();
      snapshotRef.current = { ...captureConversationScroll(containerRef.current), firstId: turns[0]?.id };
      if (containerRef.current.scrollTop <= 80) requestOlder();
    }}>
    <div ref={contentRef} style={{ paddingBottom: bottomInset + 24 }} className="mx-auto flex min-h-full max-w-[960px] flex-col gap-[48px] pb-[24px]">
      {loading ? <div role="status" aria-label="会话内容加载中" className={`flex items-center justify-center ${turns.length ? '' : 'flex-1'}`}>
        <DotsLoading size={5} color="#2DC3E1" gap={4} />
      </div> : <RemoteReadStatus error={error} onRetry={onLoadMore} />}
      {hasMore && <div className="flex justify-center"><Button variant="link" disabled={loading} onClick={onLoadMore}>加载更早内容</Button></div>}
      {!loading && !error && turns.length === 0 && <div className="flex flex-1 flex-col items-center justify-center gap-[12px] text-center">
        <h2 className="text-[20pt] text-text-primary">开始你的创作</h2>
        <p className="max-w-[420px] text-[14px] text-text-hint">在输入框内切换图片/视频/音频生成</p>
      </div>}
      {turns.map((turn, index) => <article key={turn.id} data-turn-id={turn.id} aria-label={turn.label || '生成任务'} className="flex flex-col gap-[10px]">
        {turnDateLabel(turn, turns[index - 1]) && <h3 className="py-[8px] text-[20px] font-normal text-text-primary">{turnDateLabel(turn, turns[index - 1])}</h3>}
        <div className="min-w-0"><CreationConversationReferences key={turn.id} turn={turn} resolveReferences={resolveTurnReferences} /><CreationConversationPrompt turn={turn} onDeleteTurn={onDeleteTurn} /></div>
        <div className="flex flex-col gap-[12px]">{renderResults?.(turn)}</div>
      </article>)}
    </div>
  </div>
    {showReturnToBottom && <div className="pointer-events-none absolute inset-x-0 z-[19] flex justify-center" style={{ bottom: bottomInset - 2 }}>
      <Button variant="secondary" className="pointer-events-auto cursor-pointer" onClick={() => {
        const container = containerRef.current;
        container?.scrollTo({ top: container.scrollHeight, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
      }}>↓ 回到底部</Button>
    </div>}
  </>;
}
