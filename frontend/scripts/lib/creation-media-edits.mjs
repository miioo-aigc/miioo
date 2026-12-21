import { createAssetAsyncScope } from '../../src/utils/assetAsyncScope.js';
import { createConversationAdapter } from '../../src/api/CreationConversationAdapter.js';
import { editParameters } from '../../src/api/CreationMediaEdit.js';
import { createCreationConversationStore } from '../../src/stores/creationConversationStore.js';
import { createCreationConversationController } from '../../src/components/creation/CreationConversationController.js';
import { createAssetConversationEditAction } from '../../src/components/assets/AssetConversationEditAction.js';

export function tabStorage() {
  const data = new Map();
  return { data, getItem: key => data.get(key), setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
}

export function editReceipt({ requestId, sessionId, input }, status = 'ready') {
  const { operation } = input;
  const mediaType = operation === 'video.frame_extract' ? 'image' : operation.split('.')[0];
  const taskKind = ['image.crop', 'image.flip'].includes(operation) ? 'local'
    : (operation.startsWith('audio.') || ['video.frame_extract', 'video.trim'].includes(operation)) ? 'compute.media' : mediaType;
  const session = { id: sessionId || 'daily-id', sessionType: sessionId ? 'normal' : 'daily_edit',
    businessDate: sessionId ? null : '2026-12-18', title: '用户已改名', lastAcceptedAt: '2026-12-18T01:00:00Z' };
  const card = { index: 0, type: mediaType, status, id: requestId + ':0',
    ...(status === 'ready' && { assetId: 'out', historyId: 'history-out', originalUrl: '/original' }) };
  return { session, requestId, turn: { id: 'turn-' + requestId, sequence: 2, sessionId: session.id, requestId,
    input, taskKind, taskId: taskKind === 'local' ? null : 'job', mediaType, expectedCount: 1,
    state: status === 'ready' ? 'completed' : status, cards: [card] } };
}

export function fixture(type, { api, storage = tabStorage(), ownerId = 'owner', getEditSignal, onResume, wait = async () => {} } = {}) {
  const store = createCreationConversationStore(ownerId);
  const changes = [];
  const onChange = (id, card) => changes.push([id, card.status]);
  const calls = [];
  const transport = createConversationAdapter({
    prepareEdit: ({ operation, options }) => editParameters(operation, options, async () => ({ assetId: 'png' })),
    submit: async body => { calls.push(body); return editReceipt(body); },
    ...api,
  });
  const controller = createCreationConversationController(store, transport, { editStorage: storage, onEditChange: onChange, getEditSignal, onResume, wait });
  const card = { id: 'slot', index: 0, type, status: 'ready', assetId: 'asset', historyId: 'history-id' };
  const target = { sessionId: 's', turnId: 'origin', outputId: card.id, slotIndex: 0 };
  store.applyTurnSnapshot({ id: target.turnId, sessionId: 's', mediaType: type, state: 'completed', sequence: 1,
    cards: [card], input: {} }, store.beginSnapshot('s'));
  const asset = createAssetConversationEditAction({ ownerId, transport, storage, wait, onChange, onResume,
    capture: createAssetAsyncScope(() => store.getState().ownerId === ownerId).capture });
  const submit = (options, source = 'creation_turn') => source === 'creation_turn'
    ? controller.submitEdit(card, target, options)
    : asset({ id: 'record', media_type: type, asset_id: 'asset' }, source, options);
  return { submit, store, calls, storage, changes, transport, target, card, controller };
}
