import { localConversationIndex } from '../components/creation/LocalConversationIndex';
import { expireCreationDraftScope, readCreationDraftFromMemory, saveCreationDraft } from '../components/creation/CreationDraftStorage';
import { HOME_PREVIEW_MODELS, matchHomePreviewModel } from '../components/home/HomePreviewModels';
import { useCreationConversationMedia } from '../components/creation/useCreationConversationMedia';
import { withDeletedSessionHandling } from '../components/creation/CreationConversationDeleted';
import { conversationCapacityReason } from '../components/creation/CreationConversationCapacity';
import { canDeleteTurn } from '../api/CreationConversationAdapter';
import { publishAssetChange, subscribeAssetChanges } from '../utils/assetManagementEvents';
import { getAuthRequestSignal } from '../api/request';
import { createSubmissionJournal } from '../components/creation/CreationSubmissionJournal';
import { useCallback, useEffect, useRef, useState } from 'react';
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

// 页面按账号挂载；首页交接、空白首轮和查回共用同一提交控制器。
function ConversationPage({ importedDraft, ownerId, isLoggedIn, onLoginClick, transport: rawTransport, acceptanceControls, manualRecovery = false, homeCreationRequest, onHomeCreationConsumed }) {
  const { entry, remember, saveRef, fresh } = useCreationConversationNavigation(ownerId, '', importedDraft);
  const [local] = useState(() => localConversationIndex(ownerId, window.localStorage));
  const [drafts, setDrafts] = useState(local.read);
  const saveIndex = (change) => {
    try { setDrafts(change()); return true; }
    catch { showGlobalToast('无法保存对话，请检查浏览器存储空间', 'warning'); return false; }
  };
  const [store] = useState(() => {
    const next = createCreationConversationStore(ownerId);
    next.selectSession(entry.sessionId);
    return next;
  });
  const [initialSessionId] = useState(entry.sessionId);
  const [deletedHandlers] = useState(() => {
    let handlers = {};
    return { set: (next) => { handlers = next; }, exit: (...args) => handlers.onExit?.(...args), refresh: () => handlers.refresh?.() };
  });
  const [transport] = useState(() => withDeletedSessionHandling(store, rawTransport, {
    onExit: deletedHandlers.exit,
    notify: (message) => showGlobalToast(message, 'warning'),
    refresh: () => deletedHandlers.refresh?.(),
  }));
  const [controller] = useState(() => createCreationConversationController(store, transport, {
    journal: createSubmissionJournal(ownerId), getEditSignal: getAuthRequestSignal,
    onResume: message => showGlobalToast(message, 'warning'),
    onEditChange: (sessionId, card, turnId) => publishAssetChange('history', { action: 'edit', sessionId, turnId, status: card.status }),
  }));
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
      if (!active || !initialSessionId) return;
      return controller.loadTurns(initialSessionId);
    }).catch((error) => { if (active) setReadError(error.message); });
    const recover = () => { if (active) {
      void Promise.all([controller.resumePendingSubmissions(), recovery.run()])
        .then(() => { if (active) setReadError(''); })
        .catch(error => { if (active) setReadError(error.message); });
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
  }, [controller, recovery, store, ownerId, isLoggedIn, transport, manualRecovery, initialSessionId]);
  useEffect(() => {
    if (!isLoggedIn || !transport) return;
    return subscribeAssetChanges(({ domain, detail }) => {
      if (domain !== 'history' && domain !== 'focus') return;
      const { activeSessionId, turns } = store.getState();
      const historyIds = new Set(detail?.historyIds);
      for (const [sessionId, records] of Object.entries(turns)) {
        const affected = domain === 'focus' ? sessionId === activeSessionId
          : Object.values(records).some(turn => turn.cards.some(card => detail?.action === 'restore'
            ? card.status === 'deleted'
            : card.status !== 'deleted' && (historyIds.has(card.historyId) || card.id === detail?.outputId)));
        if (affected) void controller.refreshLoadedTurns(sessionId).catch(error => setReadError(error.message));
      }
    });
  }, [controller, store, isLoggedIn, transport]);
  const media = useCreationConversationMedia({ store, transport, controller, saveRef, changeType: (genType) => remember({ genType }), onChanged: (id) => invalidateRef.current?.publish(id) });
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
  const draftManagement = {
    rename: ({ id }, title) => saveIndex(() => local.rename(id, title)),
    delete: async ({ id }) => {
      if (Object.values(store.getState().submissions).some(s => s.sessionKey === id && ['submitting', 'unknown'].includes(s.state))) {
        showGlobalToast('此对话有待确认的提交，请稍后再删除', 'warning');
        return false;
      }
      if (sessionKey === id) leaveInput();
      if (!saveIndex(() => local.remove(id))) return false;
      if (sessionKey === id) fresh();
      await expireCreationDraftScope({ ownerId, sessionKey: id });
      return true;
    },
  };
  const syncingTitles = useRef(new Set());
  useEffect(() => {
    for (const draft of drafts) {
      if (!draft.sessionId || syncingTitles.current.has(draft.id)) continue;
      const session = state.sessions[draft.sessionId];
      if (!session && !state.deletedSessions[draft.sessionId]) continue;
      if (!session || session.titleCustomized) {
        saveIndex(() => local.remove(draft.id));
        continue;
      }
      syncingTitles.current.add(draft.id);
      void management.rename(session, draft.title).then(saved => {
        if (!saved) return;
        saveIndex(() => local.remove(draft.id));
        invalidateRef.current?.publish(session.id);
      }).catch(() => {
        if (store.getState().sessions[session.id]) showGlobalToast('创作已提交，对话名称尚未保存，请重新命名或刷新重试', 'warning');
      });
    }
  }, [drafts, state.sessions, state.deletedSessions, management, local, store]);
  useEffect(() => {
    controller.setOnAccepted((ticket, receipt) => {
      const submission = store.getState().submissions[ticket.requestId];
      if (ticket.sessionKey?.startsWith('draft:')) saveIndex(() => local.promote(ticket.sessionKey, receipt.session.id));
      if (submission.draftContext) applySubmissionAcceptance({ ticket, receipt, submission,
        sessionKey, genType: entry.genType, acceptEditor: () => prefill.clearPrefill(),
        promote: (id) => { store.selectSession(id); remember({ sessionId: id }); } });
      invalidateRef.current?.publish(receipt.session.id);
    });
    return () => controller.setOnAccepted(null);
  }, [controller, sessionKey, entry.genType, store, remember, prefill]);
  const submission = Object.values(state.submissions).find((item) => item.sessionKey === sessionKey && ['submitting', 'unknown'].includes(item.state));
  const turns = (state.turnPages[activeId]?.ids || []).map(id => state.turns[activeId][id]);
  const blockedReason = capacityReason || (submission ? '此对话有待确认的提交，请先确认受理结果' : '');
  const turnPage = state.turnPages[activeId];
  const historyLoading = (state.sessionPage.loading && !state.sessionPage.initialized)
    || (turnPage?.loading && !turnPage.initialized);
  const submit = useCallback(async payload => {
    try {
      if (blockedReason) throw new Error(blockedReason);
      const request = conversationSubmission(payload, { sessionKey, sessionId: activeId, submissions: store.getState().submissions, requestId: crypto.randomUUID() });
      await controller.submit(request);
      const result = store.getState().submissions[request.requestId];
      if (result?.state === 'rejected') showGlobalToast(result.error || '提交未受理，输入已保留，请重试', 'warning');
    } catch (error) { showGlobalToast(error.message || '提交失败，输入已保留', 'error'); }
  }, [activeId, blockedReason, controller, sessionKey, store]);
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
    void submit(request.payload);
  }, [homeCreationRequest, ownerId, sessionKey, activeId, entry.genType, leaveInput, store, remember, onHomeCreationConsumed, submit]);
  return <><CreationConversationWorkspace isLoggedIn={isLoggedIn} onLoginClick={onLoginClick}
    sessions={[...drafts.filter(draft => !draft.sessionId), ...state.sessionPage.ids.map(id => {
      const session = state.sessions[id];
      const pending = drafts.find(draft => draft.sessionId === id);
      return pending && !session.titleCustomized ? { ...session, title: pending.title } : session;
    })]} activeSessionId={sessionKey}
    sessionsLoading={state.sessionPage.loading} sessionsError={state.sessionPage.error || readError}
    sessionsHasMore={Boolean(state.sessionPage.cursor)} onSessionsRetry={load}
    newSessionBlockedReason={newSessionBlockedReason}
    onSessionsLoadMore={() => controller.loadSessions({ append: true })}
    onSessionRename={(session) => setAction({ kind: 'rename', session })}
    onSessionDelete={(session) => setAction({ kind: 'delete', session })}
    onSessionSelect={(id) => {
      if (id === sessionKey) return;
      leaveInput();
      const draft = drafts.find(row => row.id === id);
      if (draft) {
        store.selectSession(null);
        remember({ sessionId: null, temporaryKey: id, genType: draft.genType });
        return;
      }
      store.selectSession(id);
      remember({ sessionId: id });
      void controller.loadTurns(id);
    }}
    onNewSession={() => {
      if (newSessionBlockedReason) { showGlobalToast(newSessionBlockedReason, 'warning'); return; }
      leaveInput();
      const id = 'draft:' + crypto.randomUUID();
      if (!saveIndex(() => local.create(id))) return;
      store.selectSession(null);
      remember({ sessionId: null, temporaryKey: id, genType: 'image' });
    }}
    turns={turns}
    turnsLoading={turnPage?.loading || (historyLoading && !turns.length && !turnPage?.error)} turnsError={turnPage?.error}
    turnsHasMore={Boolean(state.turnPages[activeId]?.cursor)}
    onTurnsLoadMore={() => controller.loadTurns(activeId, { append: Boolean(state.turnPages[activeId]?.initialized && !state.turnPages[activeId]?.error) })}
    notice={readError}
    acceptanceControls={acceptanceControls}
    submissionStatus={<CreationSubmissionStatus key={submission?.requestId || 'none'} submission={submission} onQuery={async (id) => {
      const receipt = await controller.lookupSubmission(id);
      if (!receipt && store.getState().submissions[id]?.error) throw new Error(store.getState().submissions[id].error);
      return receipt;
    }} />}
    renderTurnResults={(turn) => <CreationConversationResults turn={turn} actions={media.actions} />}
    resolveTurnReferences={transport.resolveTurnReferences}
    onDeleteTurn={async ({ id: turnId, sessionId }) => {
      if (!canDeleteTurn(store.getState().turns[sessionId]?.[turnId])) throw new Error('当前批次暂时无法删除');
      if (!transport.deleteTurn) throw new Error('批次删除服务暂不可用');
      const ticket = store.beginSnapshot(sessionId);
      const session = await transport.deleteTurn({ turnId, sessionId });
      if (store.removeTurn(ticket, turnId, session)) invalidateRef.current?.publish(sessionId);
      showGlobalToast('已删除本次创作', 'success');
    }}
    inputProps={{ genType: entry.genType, prefillVersion: prefill.prefillVersion, prefillData: prefill.prefillData,
      onGenTypeChange: (genType) => {
        leaveInput();
        if (sessionKey.startsWith('draft:')) saveIndex(() => local.update(sessionKey, { genType }));
        remember({ genType });
      },
      showToast: showGlobalToast, submissionMode: true, onGenerate: submit, resolveDraftReferences: transport.resolveDraftReferences,
      submissionBlockedReason: historyLoading ? '会话加载完成后即可发送' : blockedReason,
      onRegisterSaveDraft: (save) => { saveRef.current = save; } }}
    renderInputCard={(props) => <CreationScopedComposer key={JSON.stringify([ownerId, activeId || entry.temporaryKey])}
      ownerId={ownerId} sessionKey={activeId || entry.temporaryKey} matchPreviewModel={matchHomePreviewModel} {...props} />} />
    {action && <CreationConversationSessionDialog key={JSON.stringify([action.kind, action.session.id])} action={action} management={action.session.id.startsWith('draft:') ? draftManagement : management}
      onClose={() => setAction(null)} onComplete={({ kind, session }) => {
        if (session.id.startsWith('draft:')) return;
        invalidateRef.current?.publish(session.id);
        if (kind === 'delete') { void controller.loadSessions(); if (entry.sessionId === session.id) { leaveInput(); fresh(); } }
      }} />}
  </>;
}
function GuestConversation({ draft, onLoginClick }) {
  const [genType, setType] = useState(draft.genType);
  const save = useRef(null);
  const login = () => {
    save.current?.();
    onLoginClick();
    return false;
  };
  return <CreationConversationWorkspace isLoggedIn={false} onNewSession={login}
    inputProps={{ genType, onGenTypeChange: type => {
      save.current?.();
      draft.genType = type;
      setType(type);
    } }}
    renderInputCard={input => <CreationScopedComposer {...input} ownerId={draft.ownerId} sessionKey={draft.sessionKey}
      previewModels={HOME_PREVIEW_MODELS[genType]} submissionMode showToast={showGlobalToast}
      onRegisterSaveDraft={callback => { save.current = callback; }}
      onGuestAssetPick={login} onBeforeGenerate={login} onGenerate={login} />} />;
}

function newGuestDraft() {
  const sessionKey = 'temporary:' + crypto.randomUUID();
  return { ownerId: 'creation-guest:' + sessionKey, sessionKey, genType: 'image' };
}

export default function CreationConversationPage(props) {
  const { ownerId, isLoggedIn } = props;
  const [guest, setGuest] = useState(() => isLoggedIn ? null : newGuestDraft());
  const [imported, setImported] = useState(null);
  useEffect(() => {
    if (!isLoggedIn) {
      if (!guest) setGuest(newGuestDraft());
      setImported(null);
      return;
    }
    if (!guest || ownerId == null) return;
    // 会话输入框将正文、参考文件与各模式参数分开存储。先同步复制到独立临时会话，再挂载账号页面。
    const target = { ownerId, sessionKey: guest.sessionKey };
    const types = ['shared', 'image', 'video', 'dubbing', 'music'];
    const drafts = types.map(type => [type, readCreationDraftFromMemory(type, guest)]);
    if (drafts.some(([, value]) => value)) {
      for (const [type, value] of drafts) if (value) void saveCreationDraft(type, value, target);
      setImported({ ownerId, entry: { sessionId: null, temporaryKey: guest.sessionKey, genType: guest.genType } });
    }
    void expireCreationDraftScope(guest);
    setGuest(null);
  }, [guest, isLoggedIn, ownerId]);
  if (guest) return <GuestConversation draft={guest} onLoginClick={props.onLoginClick} />;
  if (!isLoggedIn || ownerId == null) return null;
  return <ConversationPage key={String(ownerId)} {...props} importedDraft={imported?.ownerId === ownerId ? imported.entry : null} />;
}
