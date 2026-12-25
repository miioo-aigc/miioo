function storageKey(ownerId, projectId) {
  return `storyboard:deleted-names:${JSON.stringify([String(ownerId), String(projectId)])}`;
}

export function readDeletedNames(ownerId, projectId) {
  if (!ownerId || !projectId) return new Map();
  try {
    const entries = JSON.parse(localStorage.getItem(storageKey(ownerId, projectId)) || '[]');
    return new Map(entries.filter(([id, name]) => typeof id === 'string' && typeof name === 'string' && name.trim()));
  } catch {
    return new Map();
  }
}

export function rememberDeletedName(ownerId, projectId, id, name) {
  if (!ownerId || !projectId || !id || typeof name !== 'string' || !name.trim()) return;
  const names = readDeletedNames(ownerId, projectId);
  names.set(String(id).toLowerCase(), name);
  try {
    localStorage.setItem(storageKey(ownerId, projectId), JSON.stringify([...names]));
  } catch {
    // 浏览器禁用存储时，不能将已成功的删除报告为失败。
  }
}

// 只处理明确删除过的编号，不从未加载完整的主体列表推断删除。
export function restoreDeletedText(value, names) {
  if (!names.size) return value;
  if (typeof value === 'string') {
    return value.replace(/@\[([^[\]\r\n]+)\]/g, (token, id) => names.get(id.toLowerCase()) ?? token);
  }
  if (!value || typeof value !== 'object' || (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype)) return value;
  let result = value;
  for (const [key, item] of Object.entries(value)) {
    if (!Array.isArray(value) && !/^(?:desc|description|content|text|action|visual|scene|picture|image|video|shot|frame|screen|visualDescription|shotDescription|pictureDescription|frameDescription|imageDescription|screenDescription|visual_description|picture_description|shot_description|frame_description|image_description|screen_description|lighting|light|dialogues?|lines?|narration|creationForm|creation_form|imageForm|videoForm|[a-z_]*prompt(?:Text|_text)?)$/i.test(key)) continue;
    const next = restoreDeletedText(item, names);
    if (next === item) continue;
    if (result === value) result = Array.isArray(value) ? value.slice() : { ...value };
    result[key] = next;
  }
  return result;
}
