import { useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { createCreationConversationStore } from '../stores/creationConversationStore';
import { useCreationConversationNavigation } from '../components/creation/useCreationConversationNavigation';
import CreationConversationWorkspace from '../components/creation/CreationConversationWorkspace';
import CreationScopedComposer from '../components/creation/CreationScopedComposer';
import CreationConversationSessionDialog from '../components/creation/CreationConversationSessionDialog';
import CreationConversationMediaDetail from '../components/creation/CreationConversationMediaDetail';
import { useCreationConversationMedia } from '../components/creation/useCreationConversationMedia';
import { showGlobalToast } from '../stores/toastStore';
import { createConversationManagement } from '../components/creation/CreationConversationManagement';
import CreationConversationResults from '../components/creation/CreationConversationResults';
import { previewRatioTurns, previewCompleteTurns, previewPagedTurns, previewMixedResultTurns, createPreviewOutputTransport } from '../components/creation/CreationConversationPreviewFixtures';

// DEV-only layout harness. Never creates backend sessions or submits generation requests.
const DEMO_SESSIONS = [
  { id: 'preview-ratios', title: '全部比例 · 图片视频数量对比' },
  { id: 'preview-showcase', title: '多轮混合结果 · 本地验收' },
  { id: 'preview-mixed', title: '混合媒体会话 · 布局示例' },
  { id: 'preview-empty', title: '空白会话 · 布局示例' },
  { id: 'preview-complete', title: '完成态素材 · 本地验收' },
  { id: 'preview-pages', title: '23轮分页 · 本地验收' },
  { id: 'preview-failure', title: '管理失败重试 · 本地验收' },
  ...Array.from({ length: 20 }, (_, index) => ({ id: 'preview-list-' + index, title: ['产品海报与场景探索', '品牌短片镜头创作', '角色配音与旁白', '雨后街景的不同构图'][index % 4] + ' · ' + (index + 1) })),
];
const DEMO_TURNS = [
  { id: 'preview-image', label: '图片生成', prompt: '生成一张雨后街道的电影场景图', status: 'pending' },
  { id: 'preview-video', label: '视频生成', prompt: '为场景生成一段缓慢推进的视频', status: 'error' },
  { id: 'preview-audio', label: '配音生成', prompt: '雨停了，故事才刚刚开始。', status: 'pending' },
];
function ConversationPreview({ ownerId, isLoggedIn, onLoginClick }) {
  const { entry, remember, saveRef: saveDraftRef, fresh } = useCreationConversationNavigation(ownerId, 'preview:');
  const [store] = useState(() => {
    const next = createCreationConversationStore(ownerId);
    next.completeRead(next.beginRead(), { items: DEMO_SESSIONS.slice(0, 20), nextCursor: '20' });
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    next.completeRead(next.beginRead('preview-showcase'), { items: previewMixedResultTurns.map((turn, index) => ({ ...turn,
      submittedAt: new Date(new Date(today + 'T12:00:00+08:00').getTime() - (index < 2 ? 2 : index < 4 ? 1 : 0) * 86400000).toISOString(),
      sessionId: 'preview-showcase', sequence: index + 1, revision: 1 })) });
    next.completeRead(next.beginRead('preview-mixed'), { items: DEMO_TURNS.map((turn, index) => ({ ...turn, sessionId: 'preview-mixed', sequence: index + 1, revision: 1 })) });
    next.completeRead(next.beginRead('preview-complete'), { items: previewCompleteTurns.map((turn, index) => ({ ...turn, sessionId: 'preview-complete', sequence: index + 1, revision: 1 })) });
    next.completeRead(next.beginRead('preview-ratios'), { items: previewRatioTurns.map((turn, index) => ({ ...turn, sessionId: 'preview-ratios', sequence: index + 1, revision: 1 })) });
    next.completeRead(next.beginRead('preview-pages'), { items: previewPagedTurns.slice(-10), nextCursor: '13' });
    next.selectSession(new URLSearchParams(window.location.search).get('sample') === 'mixed' ? 'preview-showcase' : DEMO_SESSIONS.some((item) => item.id === entry.sessionId) ? entry.sessionId : null);
    return next;
  });
  const [management] = useState(() => {
    const failed = new Set();
    const failOnce = (kind, sessionId) => {
      if (sessionId === 'preview-failure' && !failed.has(kind)) {
        failed.add(kind);
        throw new Error('本地模拟请求失败，请重试');
      }
    };
    return createConversationManagement(store, {
      rename: async ({ sessionId, title }) => {
        failOnce('rename', sessionId);
        return { ...store.getState().sessions[sessionId], title, revision: (store.getState().sessions[sessionId]?.revision || 0) + 1 };
      },
      delete: async ({ sessionId }) => { failOnce('delete', sessionId); },
    });
  });
  const state = useStore(store);
  const activeSessionId = state.activeSessionId;
  const genType = entry.genType;
  const sessions = state.sessionPage.ids.map((id) => state.sessions[id]);
  const [action, setAction] = useState(null);
  const [transport] = useState(() => createPreviewOutputTransport(store));
  useEffect(() => () => transport.dispose?.(), [transport]);
  const media = useCreationConversationMedia({ store, transport, saveRef: saveDraftRef, changeType: (genType) => remember({ genType }) });
  const { prefill } = media;
  const sessionKey = activeSessionId || entry.temporaryKey;
  const draftKey = JSON.stringify([ownerId, 'preview:' + sessionKey]);
  const selectSession = (id) => { media.leaveInput(); store.selectSession(id); remember({ sessionId: id }); };
  const changeType = (type) => { media.leaveInput(); remember({ genType: type }); };
  const loadMoreSessions = () => {
    const ticket = store.beginRead(undefined, true);
    if (!ticket) return;
    const start = Number(ticket.cursor);
    const end = start + 10;
    store.completeRead(ticket, { items: DEMO_SESSIONS.slice(start, end), nextCursor: end < DEMO_SESSIONS.length ? String(end) : null });
  };
  const loadOlder = async () => {
    const ticket = store.beginRead(activeSessionId, true);
    if (!ticket) return;
    const end = Number(ticket.cursor);
    const start = Math.max(0, end - 10);
    store.completeRead(ticket, { items: previewPagedTurns.slice(start, end), nextCursor: start ? String(start) : null });
  };
  return <><CreationConversationWorkspace isLoggedIn={isLoggedIn} onLoginClick={onLoginClick}
    sessions={sessions} activeSessionId={activeSessionId}
    onSessionSelect={selectSession} onNewSession={() => { media.leaveInput(); store.selectSession(null); fresh(); }}
    onSessionRename={(session) => setAction({ kind: 'rename', session })}
    onSessionDelete={(session) => setAction({ kind: 'delete', session })}
    sessionsLoading={state.sessionPage.loading} sessionsError={state.sessionPage.error}
    sessionsHasMore={Boolean(state.sessionPage.cursor)} onSessionsLoadMore={loadMoreSessions}
    turns={(state.turnPages[activeSessionId]?.ids || []).map((id) => state.turns[activeSessionId][id])}
    turnsLoading={state.turnPages[activeSessionId]?.loading} turnsError={state.turnPages[activeSessionId]?.error}
    turnsHasMore={Boolean(state.turnPages[activeSessionId]?.cursor)} onTurnsLoadMore={loadOlder}
    notice="会话布局预览：示例会话与任务仅用于界面验收，尚未接入会话保存和生成接口。"
    inputProps={{ genType, onGenTypeChange: changeType, showToast: showGlobalToast,
      submissionBlockedReason: '布局预览，生成接口尚未接入',
      prefillVersion: prefill.prefillVersion, prefillData: prefill.prefillData,
      onRegisterSaveDraft: (save) => { saveDraftRef.current = save; } }}
    renderInputCard={(props) => <CreationScopedComposer key={draftKey} ownerId={ownerId}
      sessionKey={'preview:' + sessionKey} {...props} />}
    renderTurnResults={(turn) => <CreationConversationResults actions={media.actions} turn={{ ...turn, cards: turn.cards || [{
      id: turn.id + '-slot', type: turn.id === 'preview-image' ? 'image' : turn.id === 'preview-video' ? 'video' : 'audio',
      status: turn.status === 'error' ? 'error' : 'loading',
    }] }} />} />
    <CreationConversationMediaDetail detail={media.detail} store={store} actions={media.actions} onClose={media.closeDetail} />
    {action && <CreationConversationSessionDialog key={JSON.stringify([action.kind, action.session.id])} action={action} management={management}
      onClose={() => setAction(null)} onComplete={({ kind, session }) => { if (kind === 'delete' && activeSessionId === session.id) selectSession(null); }} />}
  </>;
}


// Changing accounts discards all mounted editor state before the next account can render.
export default function CreationConversationPreview(props) {
  return <ConversationPreview key={String(props.ownerId)} {...props} />;
}
