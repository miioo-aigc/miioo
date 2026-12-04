/** Account/tab scoped metadata. No prompt, File, token or resubmittable body. */
export function createSubmissionJournal(ownerId, storage) {
  if (storage === undefined) {
    try { storage = globalThis.sessionStorage; } catch { storage = null; }
  }
  const prefix = 'creation:pending:v1:' + encodeURIComponent(String(ownerId)) + ':';
  const valid = (r) => r?.version === 1 && r.ownerId === String(ownerId)
    && typeof r.requestId === 'string' && r.requestId && typeof r.sessionKey === 'string' && r.sessionKey
    && (r.sessionId === null || typeof r.sessionId === 'string')
    && ['image', 'video', 'dubbing'].includes(r.mediaType)
    && (r.draftContext == null || (typeof r.draftContext.sessionKey === 'string'
      && typeof r.draftContext.revision === 'string' && r.draftContext.revision.length > 0));
  return {
    save(ticket, context) {
      if (!storage) throw new Error('无法保存待确认请求，请检查浏览器存储');
      const record = { version: 1, ownerId: String(ownerId), requestId: ticket.requestId,
        sessionKey: ticket.sessionKey, sessionId: ticket.sessionId, mediaType: ticket.mediaType,
        draftContext: context ? { sessionKey: context.sessionKey, revision: context.revision } : null };
      if (!valid(record)) throw new Error('待确认请求记录无效');
      storage.setItem(prefix + encodeURIComponent(ticket.requestId), JSON.stringify(record));
    },
    read() {
      if (!storage) throw new Error('无法读取待确认请求');
      const records = [];
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (!key?.startsWith(prefix)) continue;
        const record = JSON.parse(storage.getItem(key));
        if (!valid(record) || key !== prefix + encodeURIComponent(record.requestId)) throw new Error('待确认请求记录无效');
        records.push(record);
      }
      return records;
    },
    remove(requestId) { storage?.removeItem(prefix + encodeURIComponent(requestId)); },
  };
}
