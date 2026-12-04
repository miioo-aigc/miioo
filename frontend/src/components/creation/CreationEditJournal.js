/** Account/tab scoped edit identities. Never stores media URLs, prompts or a replayable body. */
export function createEditJournal(ownerId, storage) {
  if (storage === undefined) {
    try { storage = globalThis.sessionStorage; } catch { storage = null; }
  }
  const prefix = 'creation:edit:v1:' + encodeURIComponent(String(ownerId)) + ':';
  const key = (kind, destination, mode) => prefix + encodeURIComponent(JSON.stringify([kind, destination.sessionId, destination.turnId, destination.outputId, destination.slotIndex, mode]));
  return {
    read(kind, destination, mode) {
      const value = storage?.getItem(key(kind, destination, mode));
      if (!value) return null;
      const record = JSON.parse(value);
      if (record.ownerId !== String(ownerId) || typeof record.requestId !== 'string' || !record.requestId) throw new Error('编辑待确认记录无效，请勿重复提交');
      return record;
    },
    save(kind, destination, mode, requestId, taskId) {
      if (!storage) throw new Error('无法保存编辑请求编号，请检查浏览器存储');
      storage.setItem(key(kind, destination, mode), JSON.stringify({ ownerId: String(ownerId), requestId, taskId: taskId || null }));
    },
    remove(kind, destination, mode) { storage?.removeItem(key(kind, destination, mode)); },
  };
}

/** Reopening an uncertain edit queries its original request; it never submits a new edit. */
export function withEditRecovery(transport, journal) {
  if (!transport) return transport;
  const wrap = (kind) => async (args) => {
    const { destination, options } = args;
    const previous = journal.read(kind, destination, options.mode);
    if (previous) {
      if (typeof transport.findEdit !== 'function') throw new Error('存在待确认的编辑请求，需接入原请求查询后才能继续保存');
      const receipt = await transport.findEdit({ kind, destination, mode: options.mode, ...previous });
      if (!receipt) throw new Error('原编辑请求尚未确认，请稍后重试');
      return receipt;
    }
    if (typeof transport[kind] !== 'function') throw new Error('编辑保存接口尚未接入');
    journal.save(kind, destination, options.mode, options.requestId);
    try { return await transport[kind](args); }
    catch (error) {
      if (error.rejected || error.definitiveRejection) journal.remove(kind, destination, options.mode);
      throw error;
    }
  };
  return { ...transport, editAudio: wrap('editAudio'), editVideo: wrap('editVideo') };
}
