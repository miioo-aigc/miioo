import { useCreationConversationMedia } from '../components/creation/useCreationConversationMedia';
import { withDeletedSessionHandling } from '../components/creation/CreationConversationDeleted';
import { conversationCapacityReason } from '../components/creation/CreationConversationCapacity';
import { resolveDraftReferenceInput, resolveSubmittedReferences } from '../components/creation/CreationReferenceAvailability';
import { subscribeAssetChanges } from '../utils/assetManagementEvents';
import { createSubmissionJournal } from '../components/creation/CreationSubmissionJournal';
import CreationConversationMediaDetail from '../components/creation/CreationConversationMediaDetail';
import { useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { createCreationConversationStore } from '../stores/creationConversationStore';
import { createCreationConversationController } from '../components/creation/CreationConversationController';
import { createConversationRecovery } from '../components/creation/CreationConversationRecovery';
import { useCreationConversationNavigation } from '../components/creation/useCreationConversationNavigation';
import { createConversationManagement, subscribeConversationInvalidation } from '../components/creation/CreationConversationManagement';
import CreationConversationWorkspace from '../components/creation/CreationConversationWorkspace';
import CreationConversationResults from '../components/creation/CreationConversationResults';
import CreationScopedComposer from '../components/creation/CreationScopedComposer';
import CreationConversationSessionDialog from '../components/creation/CreationConversationSessionDialog';
import { showGlobalToast } from '../stores/toastStore';
import CreationSubmissionStatus from '../components/creation/CreationSubmissionStatus';
import { applySubmissionAcceptance, conversationSubmission } from '../components/creation/CreationConversationSubmission';

/** Formal shell: no example data, legacy history requests or inferred backend endpoints.
 * Transport is deliberately absent until the new HTTP contract has been verified.
 * Submission is enabled only with an explicitly injected conversation transport. */
function ConversationPage({ ownerId, isLoggedIn, onLoginClick, transport: rawTransport, acceptanceControls, manualRecovery = false, homeCreationRequest, onHomeCreationConsumed }) {
  const { entry, remember, saveRef, fresh } = useCreationConversationNavigation(ownerId);
  const [store] = useState(() => {
    const next = createCreationConversationStore(ownerId);
    next.selectSession(entry.sessionId);
    return next;
  });
  const editorAcceptanceRef = useRef(null);
  const [deletedHandlers] = useState(() => {
    let handlers = {};
    return { set: (next) => { handlers = next; }, exit: (...args) => handlers.onExit?.(...args), refresh: () => handlers.refresh?.() };
  });
  const [transport] = useState(() => withDeletedSessionHandling(store, rawTransport, {
    onExit: deletedHandlers.exit,
    notify: (message) => showGlobalToast(message, 'warning'),
    refresh: () => deletedHandlers.refresh?.(),
  }));
  const [controller] = useState(() => createCreationConversationController(store, transport, { journal: createSubmissionJournal(ownerId) }));
  const [recovery] = useState(() => createConversationRecovery(store, transport));
  const [readError, setReadError] = useState('');
  const state = useStore(store);
  const invalidateRef = useRef(null);
  const [action, setAction] = useState(null);
  const [management] = useState(() => createConversationManagement(store, transport));
  const load = () => controller.loadSessions().catch((error) => setReadError(error.message));
  useEffect(() => {
    if (!isLoggedIn || !transport) return;
    let active = true;
    void controller.loadSessions().then(() => {
      if (!active || !entry.sessionId) return;
      return controller.loadTurns(entry.sessionId);
    }).catch((error) => { if (active) setReadError(error.message); });
    const recover = () => { if (active) {
      void controller.resumePendingSubmissions().catch((error) => { if (active) setReadError(error.message); });
      void recovery.run().catch((error) => { if (active) setReadError(error.message); });
    } };
    recover();
    const interval = manualRecovery ? null : window.setInterval(recover, 10000);
    const invalidation = subscribeConversationInvalidation(ownerId, (sessionId) => {
      void controller.loadSessions().catch((error) => setReadError(error.message));
      if (store.getState().activeSessionId === sessionId) void controller.loadTurns(sessionId).catch((error) => setReadError(error.message));
    });
    invalidateRef.current = invalidation;
    window.addEventListener('online', recover);
    return () => { active = false; invalidateRef.current = null; window.clearInterval(interval); invalidation.dispose(); window.removeEventListener('online', recover); };
    // This account-scoped shell mounts once; navigation does not restart recovery.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller, recovery, store, ownerId, isLoggedIn, transport, manualRecovery]);
  useEffect(() => {
    if (!isLoggedIn || !transport) return;
    return subscribeAssetChanges(({ domain }) => {
      if (domain !== 'history' && domain !== 'focus') return;
      for (const id of Object.keys(store.getState().turns)) {
        void controller.refreshLoadedTurns(id).catch((error) => setReadError(error.message));
      }
    });
  }, [controller, store, isLoggedIn, transport]);
  const media = useCreationConversationMedia({ store, transport, saveRef, changeType: (genType) => remember({ genType }), onChanged: (id) => invalidateRef.current?.publish(id) });
  const { leaveInput, prefill } = media;
  useEffect(() => {
    deletedHandlers.set({ onExit: (_id, active) => {
      setAction(null);
      if (active) { leaveInput(); fresh(); }
    }, refresh: () => controller.loadSessions() });
    return () => deletedHandlers.set({});
  }, [controller, leaveInput, fresh, deletedHandlers]);
  const activeId = state.activeSessionId;
  const newSessionBlockedReason = conversationCapacityReason(state.sessionPage.total, null);
  const capacityReason = conversationCapacityReason(state.sessionPage.total, activeId);
  const sessionKey = activeId || entry.temporaryKey;
  useEffect(() => {
    controller.setOnAccepted((ticket, receipt) => {
      applySubmissionAcceptance({ ticket, receipt, submission: store.getState().submissions[ticket.requestId],
        sessionKey, genType: entry.genType, acceptEditor: (revision) => {
          editorAcceptanceRef.current?.(revision);
          prefill.clearPrefill();
        },
        promote: (id) => { store.selectSession(id); remember({ sessionId: id }); } });
      invalidateRef.current?.publish(receipt.session.id);
    });
    return () => controller.setOnAccepted(null);
  }, [controller, sessionKey, entry.genType, store, remember, prefill]);
  const submission = Object.values(state.submissions).find((item) => item.sessionKey === sessionKey && ['submitting', 'unknown'].includes(item.state));
  const submit = async (payload) => {
    const origin = store.getState();
    try {
    const capacity = conversationCapacityReason(origin.sessionPage.total, origin.activeSessionId);
    if (capacity) throw new Error(capacity);
    payload = await resolveDraftReferenceInput(payload, transport?.resolveDraftReferences);
    const current = store.getState();
    if (current.activeSessionId !== origin.activeSessionId || current.ownerId !== origin.ownerId || current.epoch !== origin.epoch) return;
    const request = conversationSubmission(payload, { sessionKey, sessionId: activeId, submissions: store.getState().submissions, requestId: crypto.randomUUID() });
    await controller.submit(request);
    const result = store.getState().submissions[request.requestId];
    if (result?.state === 'rejected') showGlobalToast(result.error || '提交未受理，输入已保留，请重试', 'warning');
    } catch (error) { showGlobalToast(error.message || '参考素材校验失败，请重试', 'error'); }
  };
  const homeRequestRef = useRef(null);
  useEffect(() => {
    const request = homeCreationRequest;
    if (!request || request.ownerId !== ownerId || homeRequestRef.current === request.id) return;
    if (sessionKey !== request.sessionKey || activeId || entry.genType !== request.payload.genType) {
      leaveInput();
      store.selectSession(null);
      remember({ sessionId: null, temporaryKey: request.sessionKey, genType: request.payload.genType });
      return;
    }
    homeRequestRef.current = request.id;
    onHomeCreationConsumed?.();
    if (!transport) {
      showGlobalToast('warning', '会话服务尚未接入，输入已保留，暂时无法生成');
      return;
    }
    void submit(request.payload).catch((error) => showGlobalToast('warning', error.message || '提交失败，输入已保留'));
    // 每个首页请求只交接一次；沿用同一草稿作用域，保留素材和参数。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeCreationRequest, ownerId, sessionKey, activeId, entry.genType, transport]);
  return <><CreationConversationWorkspace isLoggedIn={isLoggedIn} onLoginClick={onLoginClick}
    sessions={state.sessionPage.ids.map((id) => state.sessions[id])} activeSessionId={activeId}
    sessionsLoading={state.sessionPage.loading} sessionsError={state.sessionPage.error || readError}
    sessionsHasMore={Boolean(state.sessionPage.cursor)} onSessionsRetry={load}
    newSessionBlockedReason={newSessionBlockedReason}
    onSessionsLoadMore={() => controller.loadSessions({ append: true })}
    onSessionRename={(session) => setAction({ kind: 'rename', session })}
    onSessionDelete={(session) => setAction({ kind: 'delete', session })}
    onSessionSelect={(id) => { leaveInput(); store.selectSession(id); remember({ sessionId: id }); void controller.loadTurns(id); }}
    onNewSession={() => { if (newSessionBlockedReason) { showGlobalToast(newSessionBlockedReason, 'warning'); return; } leaveInput(); store.selectSession(null); fresh(); }}
    turns={(state.turnPages[activeId]?.ids || []).map((id) => state.turns[activeId][id])}
    turnsLoading={state.turnPages[activeId]?.loading} turnsError={state.turnPages[activeId]?.error}
    turnsHasMore={Boolean(state.turnPages[activeId]?.cursor)}
    onTurnsLoadMore={() => controller.loadTurns(activeId, { append: Boolean(state.turnPages[activeId]?.initialized && !state.turnPages[activeId]?.error) })}
    notice={!transport ? '会话服务尚未接入，暂时无法读取或提交任务。' : readError}
    acceptanceControls={acceptanceControls}
    submissionStatus={<CreationSubmissionStatus key={submission?.requestId || 'none'} submission={submission} onQuery={async (id) => {
      const receipt = await controller.lookupSubmission(id);
      if (!receipt && store.getState().submissions[id]?.error) throw new Error(store.getState().submissions[id].error);
      return receipt;
    }} />}
    renderTurnResults={(turn) => <CreationConversationResults turn={turn} actions={media.actions} />}
    resolveTurnReferences={transport ? (turn) => resolveSubmittedReferences(transport, { sessionId: turn.sessionId, turnId: turn.id }) : undefined}
    inputProps={{ genType: entry.genType, prefillVersion: prefill.prefillVersion, prefillData: prefill.prefillData,
      onGenTypeChange: (genType) => { leaveInput(); remember({ genType }); },
      showToast: showGlobalToast, submissionMode: true, onGenerate: submit, resolveDraftReferences: transport?.resolveDraftReferences,
      submissionBlockedReason: !transport ? '会话服务尚未接入' : capacityReason || (submission ? '此对话有待确认的提交，请先确认受理结果' : ''),
      onRegisterAcceptance: (accept) => { editorAcceptanceRef.current = accept; },
      onRegisterSaveDraft: (save) => { saveRef.current = save; } }}
    renderInputCard={(props) => <CreationScopedComposer key={JSON.stringify([ownerId, activeId || entry.temporaryKey])}
      ownerId={ownerId} sessionKey={activeId || entry.temporaryKey} {...props} />} />
    <CreationConversationMediaDetail detail={media.detail} store={store} actions={media.actions} onClose={media.closeDetail} />
    {action && <CreationConversationSessionDialog key={JSON.stringify([action.kind, action.session.id])} action={action} management={management}
      onClose={() => setAction(null)} onComplete={({ kind, session }) => {
        invalidateRef.current?.publish(session.id);
        if (kind === 'delete') { void controller.loadSessions(); if (entry.sessionId === session.id) { leaveInput(); fresh(); } }
      }} />}
  </>;
}
export default function CreationConversationPage(props) {
  return <ConversationPage key={String(props.ownerId)} {...props} />;
}
