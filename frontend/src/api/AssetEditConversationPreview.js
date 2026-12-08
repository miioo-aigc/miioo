import { previewHistoryEdit } from './assetManagementDevelopmentMock';
import { conversationDay } from '../components/creation/CreationConversationEntry';

/** DEV acceptance service. Shares one account-scoped state with the conversation shell. */
export function createAssetEditConversationPreview(ownerId, storage = sessionStorage) {
  const key = 'asset-edit-conversations:v1:' + String(ownerId);
  const read = () => JSON.parse(storage.getItem(key) || 'null') || { sessions: [], turns: [], receipts: {} };
  const write = data => storage.setItem(key, JSON.stringify(data));
  const page = (items, cursor, limit = 10) => { const offset = Number(cursor || 0); return { items: items.slice(offset, offset + limit), nextCursor: offset + limit < items.length ? String(offset + limit) : null }; };
  return {
    developmentPreview: true,
    async submitAssetEdit({ requestId, source, mediaType, destination, options }) {
      let data = read();
      if (data.receipts[requestId]) return data.receipts[requestId];
      if (destination.mode !== 'today_recent') throw new Error('演示仅支持今日最近提交会话');
      const now = new Date().toISOString();
      let session = data.sessions.filter(s => conversationDay(new Date(s.lastAcceptedAt)) === conversationDay()).sort((a, b) => b.lastAcceptedAt.localeCompare(a.lastAcceptedAt))[0];
      if (!session && data.sessions.length >= 100) throw Object.assign(new Error('会话已满100个'), { definitiveRejection: true });
      if (!session) { session = { id: crypto.randomUUID(), title: '资产编辑演示', revision: 0, lastAcceptedAt: now }; data.sessions.push(session); }
      session.lastAcceptedAt = now; session.revision++;
      const type = options.mode === 'frame_extract' ? 'image' : mediaType;
      const mode = options.edit_mode || options.mode;
      const turn = { id: crypto.randomUUID(), sessionId: session.id, sequence: data.turns.filter(t => t.sessionId === session.id).length + 1, revision: 1, state: 'running',
        edit_type: mediaType + '_edit', edit_mode: mode, genType: mediaType === 'audio' ? 'dubbing' : mediaType,
        createdAt: now, prompt: '资产二次编辑 · 演示处理', cards: [{ id: crypto.randomUUID(), type, status: 'loading' }] };
      data.turns.push(turn);
      const receipt = { requestId, session: { ...session }, turn: structuredClone(turn) };
      data.receipts[requestId] = receipt; write(data);
      void previewHistoryEdit(source.resource_id, options, source.resource_type).then(result => {
        data = read(); const target = data.turns.find(t => t.id === turn.id);
        if (!target) return;
        target.revision++; target.state = 'done';
        target.cards = [{ id: result.asset_id, backendId: result.asset_id, type, status: 'done', imageUrl: result.originalUrl, videoUrl: result.videoUrl, audioUrl: result.originalUrl, originalUrl: result.originalUrl }];
        write(data);
      }).catch(error => { data = read(); const target = data.turns.find(t => t.id === turn.id); if (target) { target.revision++; target.state = 'error'; target.cards = [{ ...target.cards[0], status: 'error', error: error.message }]; write(data); } });
      return receipt;
    },
    async findAssetEdit({ requestId }) { return read().receipts[requestId] || null; },
    async listSessions({ cursor, limit }) { const sessions = read().sessions.sort((a, b) => b.lastAcceptedAt.localeCompare(a.lastAcceptedAt)); return { ...page(sessions, cursor, limit), total: sessions.length }; },
    async listTurns({ sessionId, cursor, limit }) { return page(read().turns.filter(t => t.sessionId === sessionId).sort((a, b) => b.sequence - a.sequence), cursor, limit); },
    async listActiveTurns() { return { items: read().turns, nextCursor: null }; },
  };
}
