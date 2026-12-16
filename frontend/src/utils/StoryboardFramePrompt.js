/** 仅修复旧首尾帧文本中的已知主体编号，不猜未知编号或普通名称。 */
export function bindFramePromptSubjects(prompt, subjects = []) {
  const ids = new Set(subjects.map(item => String(item.id || item.subjectId || item.subject_id || '').toLowerCase()).filter(Boolean));
  return String(prompt ?? '').replace(/(@?)\[([^[\]\r\n]+)\]/g, (token, at, id) =>
    ids.has(id.toLowerCase()) ? `@[${id}]` : token);
}
