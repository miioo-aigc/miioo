import { useToastStore } from './toastStore.js';
import { enterAcceptedAssetConversation } from '../components/creation/CreationConversationEntry.js';

export function notifyMediaEditAccepted(receipt, genType = 'image') {
  if (!receipt || !['image', 'video', 'audio'].includes(genType) || window.location.pathname === '/workspace/create') return;
  if (['failed', 'rejected', 'cancelled', 'canceled'].includes(receipt.status || receipt.state)) return;
  const sessionId = receipt.session?.id;
  if (!sessionId || receipt.turn?.sessionId !== sessionId || !receipt.turn.id) return;
  if ([receipt.turn.status, receipt.turn.state, receipt.turn.cards?.[0]?.status].some(status =>
    ['failed', 'error', 'rejected', 'cancelled', 'canceled', 'materialization_failed'].includes(status))) return;
  useToastStore.getState().showEditNotice({ sessionId, genType: genType === 'audio' ? 'dubbing' : genType });
}

export function viewMediaEdit({ sessionId, genType }, ownerId) {
  if (sessionId && ownerId) {
    try {
      enterAcceptedAssetConversation(ownerId, { session: { id: sessionId } }, { storage: window.localStorage, genType });
      return;
    } catch { /* 存储不可用时仍可进入创作查看会话列表。 */ }
  }
  window.history.pushState({}, '', '/workspace/create?view=conversation-live');
  window.dispatchEvent(new PopStateEvent('popstate'));
}
