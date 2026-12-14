/** 仅存非敏感选项，账号/项目/主体三层隔离；不存提示词、素材或凭据。 */
const prefix = 'mio:subject-generation-options:v1:';
function storageKey(ownerId, projectId, subjectId) {
  return ownerId && projectId && subjectId ? prefix + JSON.stringify([String(ownerId), String(projectId), String(subjectId)]) : null;
}
function optionsOnly(value) {
  const options = {};
  for (const field of ['model', 'ratio', 'resolution']) {
    if (typeof value?.[field] === 'string' && value[field].trim() && value[field].length <= 512) options[field] = value[field];
  }
  return options;
}
export function readSubjectGenerationPreferences(ownerId, projectId, subjectId) {
  const key = storageKey(ownerId, projectId, subjectId);
  if (!key) return {};
  try { return optionsOnly(JSON.parse(localStorage.getItem(key))); } catch { return {}; }
}
export function saveSubjectGenerationPreferences(ownerId, projectId, subjectId, value) {
  const key = storageKey(ownerId, projectId, subjectId);
  if (!key) throw new Error('登录或主体信息尚未就绪，无法保存本机选项');
  try {
    const options = { ...readSubjectGenerationPreferences(ownerId, projectId, subjectId), ...optionsOnly(value) };
    localStorage.setItem(key, JSON.stringify(options));
  } catch { throw new Error('本机生成选项保存失败，请检查浏览器存储后重试'); }
}
