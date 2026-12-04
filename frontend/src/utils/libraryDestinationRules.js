/** 产品根目录为第 1 层；从已选子树计算目标深度，不依赖后端内部深度口径。 */
export async function readLibrarySubtrees(api, ids) {
  const forbidden = new Set();
  let height = 0;
  async function visit(id, level, ancestors) {
    if (ancestors.has(id)) throw new Error('目录结构异常，请刷新后重试');
    forbidden.add(id); height = Math.max(height, level);
    const nextAncestors = new Set([...ancestors, id]);
    let cursor;
    do {
      const page = await api.library.nodes({ folderId: id, cursor });
      for (const item of page?.items || []) if (item.node_type === 'folder') await visit(item.id, level + 1, nextAncestors);
      cursor = page?.next_cursor;
    } while (cursor);
  }
  for (const id of ids) await visit(id, 1, new Set());
  return { forbidden, height };
}
