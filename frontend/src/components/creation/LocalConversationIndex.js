// 列表只存账号下的草稿索引，文件与提示词继续由会话草稿库保存。
export function localConversationIndex(ownerId, storage) {
  const key = JSON.stringify(['creation-local-sessions-v1', String(ownerId)]);
  const read = () => {
    try {
      const entries = JSON.parse(storage.getItem(key) || '[]');
      return entries.filter(entry => entry?.id?.startsWith('draft:'));
    } catch { return []; }
  };
  function write(entries) {
    storage.setItem(key, JSON.stringify(entries));
    return entries;
  }
  return {
    read,
    create(id) {
      const entries = read();
      const titles = new Set(entries.map(entry => entry.title));
      let n = 1;
      while (titles.has('新对话 ' + n)) n++;
      return write([{ id, title: '新对话 ' + n, titleCustomized: false, genType: 'image' }, ...entries]);
    },
    rename(id, title) {
      return this.update(id, { title: title.trim(), titleCustomized: true });
    },
    promote(id, sessionId) {
      const draft = read().find(item => item.id === id);
      // 旧草稿没有手动命名标记，只有自动生成的编号名称应随提示词更新。
      const custom = draft?.titleCustomized ?? !/^新对话 [1-9]\d*$/.test(draft?.title);
      if (!draft?.title || !custom) return this.remove(id);
      return this.update(id, { sessionId });
    },
    update(id, patch) {
      return write(read().map(entry => entry.id === id ? { ...entry, ...patch } : entry));
    },
    remove(id) { return write(read().filter(entry => entry.id !== id)); },
  };
}
