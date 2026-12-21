/** 标签页内只保留待确认的请求与任务身份。每日会话由服务端决定。 */
export function createEditJournal(ownerId, storage = globalThis.sessionStorage) {
  const key = (source, operation) => JSON.stringify(['creation-edit-v2', ownerId, source, operation]);
  return {
    read(source, operation) {
      const value = storage?.getItem(key(source, operation));
      if (!value) return null;
      const record = JSON.parse(value);
      if (!record?.requestId) throw new Error('编辑待确认记录无效，请勿重复提交');
      return record;
    },
    save(source, operation, identity) {
      if (!storage) throw new Error('无法保存编辑请求编号，请检查浏览器存储');
      storage.setItem(key(source, operation), JSON.stringify(identity));
    },
    remove(source, operation, requestId) {
      if (this.read(source, operation)?.requestId === requestId) storage.removeItem(key(source, operation));
    },
  };
}
