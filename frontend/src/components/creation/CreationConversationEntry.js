/** Local navigation metadata only; no server conversations or media stored here. */
export function conversationDay(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

/** Explicit server acceptance may select its fixed destination, including across midnight. */
export function enterAcceptedAudioConversation(ownerId, receipt, options) {
  return enterAcceptedAssetConversation(ownerId, receipt, { ...options, genType: 'dubbing' });
}
export function enterAcceptedAssetConversation(ownerId, receipt, { storage, genType, preview = false, navigate = (url) => {
  window.history.pushState({}, '', url);
  window.dispatchEvent(new PopStateEvent('popstate'));
} }) {
  const manager = createConversationEntry(ownerId, storage);
  manager.remember({ ...manager.enter(), sessionId: receipt.session.id, genType });
  const saved = JSON.parse(storage.getItem(JSON.stringify(['creation-entry-v1', String(ownerId)])) || 'null');
  if (saved?.sessionId !== receipt.session.id || saved.genType !== genType) throw new Error('任务已受理，但无法保存目标会话位置，请检查浏览器存储后查询原请求');
  navigate('/workspace/create?view=' + (preview ? 'asset-edit-preview' : 'conversation-live'));
}
export function createConversationEntry(ownerId, storage, now = () => new Date(), uuid = () => crypto.randomUUID()) {
  const key = JSON.stringify(['creation-entry-v1', String(ownerId)]);
  const read = () => { try { return JSON.parse(storage.getItem(key)); } catch { return null; } };
  const write = (entry) => { try { storage.setItem(key, JSON.stringify(entry)); } catch { /* local persistence is optional */ } return entry; };
  return {
    enter() {
      const old = read();
      const day = conversationDay(now());
      if (old?.day === day && old.temporaryKey && ['image', 'video', 'dubbing'].includes(old.genType)) return old;
      return write({ day, sessionId: null, temporaryKey: 'temporary:' + uuid(), genType: 'image', expiredTemporaryKey: old?.temporaryKey || null });
    },
    remember(entry) { return write({ ...entry, day: conversationDay(now()), expiredTemporaryKey: null }); },
    fresh() { return write({ day: conversationDay(now()), sessionId: null, temporaryKey: 'temporary:' + uuid(), genType: 'image' }); },
  };
}
