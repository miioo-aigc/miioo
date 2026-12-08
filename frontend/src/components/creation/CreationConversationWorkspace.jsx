import { useLayoutEffect, useRef, useState } from 'react';
import CreationSessionSidebar from './CreationSessionSidebar';
import CreationLoginEmptyState from './CreationLoginEmptyState';
import CreationConversationTurns from './CreationConversationTurns';

/**
 * 2026-12-04: Expanded dubbing height must propagate through the scoped composer to its surface.
 * Controlled conversation layout: session navigation, oldest-first turns and a persistent composer.
 * No API, Store, draft persistence or legacy history conversion. The page owns accepted tasks.
 * renderTurnResults reuses the media cards through the integration layer, never infers media from input mode.
 */
export default function CreationConversationWorkspace({
  isLoggedIn = true, onLoginClick, sessions = [], activeSessionId = null,
  sessionsLoading = false, sessionsError, sessionsHasMore = false,
  onSessionsRetry, onSessionsLoadMore, onSessionSelect, onNewSession, onSessionRename, onSessionDelete,
  turns = [], turnsLoading = false, turnsError, turnsHasMore = false, onTurnsLoadMore,
  renderTurnResults, renderInputCard, inputProps = {}, notice, submissionStatus, acceptanceControls, resolveTurnReferences, newSessionBlockedReason,
}) {
  const [dubbingParamsExpanded, setDubbingParamsExpanded] = useState(false);
  const footerRef = useRef(null);
  const [footerHeight, setFooterHeight] = useState(220);
  useLayoutEffect(() => {
    if (!footerRef.current) return;
    const observer = new ResizeObserver(([entry]) => setFooterHeight(entry.target.getBoundingClientRect().height));
    observer.observe(footerRef.current);
    return () => observer.disconnect();
  }, [isLoggedIn]);
  return (
    <div className="flex h-full min-h-0 flex-1 pb-[24px]">
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden rounded-[16px] border border-stroke-normal bg-surface-content-area">
        <CreationSessionSidebar sessions={sessions} activeSessionId={activeSessionId} loading={sessionsLoading}
          error={sessionsError} hasMore={sessionsHasMore} onRetry={onSessionsRetry}
          onLoadMore={onSessionsLoadMore} onSelect={onSessionSelect} onNew={onNewSession} onRename={onSessionRename} onDelete={onSessionDelete} newSessionBlockedReason={newSessionBlockedReason} />
        <section aria-label="会话内容" className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          {isLoggedIn === false ? <CreationLoginEmptyState onLoginClick={onLoginClick} /> : <>
            {acceptanceControls}
            {notice && <p role="status" className="shrink-0 px-[24px] pt-[16px] pb-[12px] text-font-size-12 text-text-alert">{notice}</p>}
            <CreationConversationTurns key={activeSessionId || 'new'} turns={turns} loading={turnsLoading}
              error={turnsError} hasMore={turnsHasMore} onLoadMore={onTurnsLoadMore} renderResults={renderTurnResults} bottomInset={footerHeight} resolveTurnReferences={resolveTurnReferences} />
            <footer ref={footerRef} className="creation-conversation-composer pointer-events-none absolute inset-x-0 bottom-0 z-[20] px-[24px] pb-[16px] pt-[12px]" style={{ background: 'linear-gradient(to bottom, transparent, #161616)' }}>
              <div className="pointer-events-auto">
              {submissionStatus}
              <div className="mx-auto w-full max-w-[960px]" style={{ height: dubbingParamsExpanded && inputProps.genType === 'dubbing' ? 'max(240px, 45vh)' : 'auto' }}>
                {renderInputCard?.({ ...inputProps, width: '100%', dubbingParamsExpanded, onDubbingParamsExpandedChange: setDubbingParamsExpanded })}
              </div>
              </div>
            </footer>
          </>}
        </section>
      </div>
    </div>
  );
}
