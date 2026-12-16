export function canvasImportItems(items) {
  if (!Array.isArray(items) || !items.length || items.length > 200) throw new Error('请选择1至200条资产');
  const seen = new Set();
  return items.map(item => {
    const kind = item.type ?? item.resource_type ?? item.source_type ?? item.kind;
    const history = ['history','generation_history','asset_history'].includes(kind);
    const library = ['libraryItem','library_item','personal_library_item','personal_item','library'].includes(kind);
    const id = (history ? item.historyId ?? item.history_id : item.libraryItemId ?? item.library_item_id) ?? item.resource_id ?? item.source_id;
    if ((!history && !library) || typeof id !== 'string' || !id.trim()) throw new Error('资产缺少来源编号');
    const key = (history ? 'h:' : 'l:') + id;
    if (seen.has(key)) throw new Error('请勿重复选择同一条资产');
    seen.add(key);
    return history ? {type:'history',historyId:id} : {type:'libraryItem',libraryItemId:id};
  });
}

export function mapCanvasImportReceipt(data, items) {
  const rows = data?.inputToNode;
  if (!data?.projectId || !data.canvasId || !Array.isArray(rows) || rows.length !== items.length) throw new Error('画布导入结果尚未确认，请核对项目列表');
  const used = new Set();
  const mappings = items.map(input => {
    const row = rows.find(candidate => candidate.type === input.type && (input.type === 'history'
      ? candidate.historyId === input.historyId : candidate.libraryItemId === input.libraryItemId));
    if (!row?.nodeId || used.has(row.nodeId)) throw new Error('画布导入映射不完整，请核对项目列表');
    used.add(row.nodeId);
    return {...row,node_id:row.nodeId};
  });
  return {...data,project_id:data.projectId,canvas_id:data.canvasId,input_to_node:mappings};
}
