import { useEffect, useRef, useState } from 'react';
import CreationSessionListItem from './CreationSessionListItem';
import { Button } from '../ui';
import RemoteReadStatus from '../feedback/RemoteReadStatus';
import DotsLoading from '../DotsLoading';

/** Controlled session navigation. Pagination and persistence belong to the page. */
export default function CreationSessionSidebar({ sessions, activeSessionId, loading, error, hasMore, onRetry, onLoadMore, onSelect, onNew, onRename, onDelete, newSessionBlockedReason }) {
  const [scrolling, setScrolling] = useState(false);
  const scrollTimer = useRef(null);
  useEffect(() => () => clearTimeout(scrollTimer.current), []);
  const handleScroll = () => {
    setScrolling(true);
    clearTimeout(scrollTimer.current);
    scrollTimer.current = setTimeout(() => setScrolling(false), 800);
  };
  return (
    <aside aria-label="创作会话" className="flex min-h-0 w-[260px] shrink-0 flex-col gap-[12px] border-r border-stroke-normal px-[12px] py-[16px] [&_button:not(:disabled)]:cursor-pointer">
      <h2 className="shrink-0 text-font-size-12 text-text-hint">最近对话</h2>
      <div onScroll={handleScroll} data-scrolling={scrolling} className="creation-session-scrollbar -mr-[8px] flex min-h-0 flex-1 flex-col gap-[12px] overflow-y-auto pr-[8px]">
        {loading ? <div role="status" aria-label="最近对话加载中" className="flex justify-center py-[12px]"><DotsLoading size={4} color="#2DC3E1" gap={3} /></div>
          : <RemoteReadStatus error={error} onRetry={onRetry} />}
        {!loading && !error && sessions.length === 0 && <p className="text-font-size-12 text-text-hint">点击新建对话开始创作</p>}
        <nav aria-label="最近对话列表" className="flex shrink-0 flex-col gap-[0px]">
          {sessions.map((session) => <CreationSessionListItem key={session.id} session={session}
            selected={activeSessionId === session.id} onSelect={() => onSelect?.(session.id)} onRename={onRename} onDelete={onDelete} />)}
        </nav>
        {hasMore && <button type="button" onClick={onLoadMore} disabled={loading} className="self-start border-0 bg-transparent px-[12px] py-[4px] text-left text-font-size-14 text-white/40 hover:text-white disabled:opacity-50">更多</button>}
      </div>
      {newSessionBlockedReason && <p role="status" className="text-font-size-12 text-text-hint">{newSessionBlockedReason}</p>}
      <Button variant="secondary" disabled={Boolean(newSessionBlockedReason)} onClick={onNew} style={{ height: '36px', width: '100%', border: 'none', outline: 'none', backgroundColor: 'rgba(255, 255, 255, 0.05)', boxShadow: 'none' }}>＋ 新建对话</Button>
    </aside>
  );
}
