export const NAME_MAX_LENGTH = 50;
export const NAME_HINT = '仅支持中文、英文、数字、空格和常用标点，不支持表情及其他特殊符号';
const CHARACTER = /^[\p{Script=Han}a-zA-Z0-9 ，。！？、；：“”‘’（）【】《》〈〉「」『』…—,.!?;:'"()[\]{}_\-/]$/u;

export function normalizeName(value, limit = NAME_MAX_LENGTH) {
  return Array.from(String(value ?? '')).filter(character => CHARACTER.test(character)).slice(0, limit).join('');
}

export function validateName(value, limit = NAME_MAX_LENGTH) {
  const name = String(value ?? '');
  if (!name.trim()) return '名称不能为空';
  if (Array.from(name).length > limit) return `名称不能超过${limit}个字`;
  if (Array.from(name).some(character => !CHARACTER.test(character))) return NAME_HINT;
  return '';
}
