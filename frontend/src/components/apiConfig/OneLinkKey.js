export function maskOneLinkKey(value) {
  const key = value.trim();
  if (!key) return '';
  return key.length > 8 ? `${key.slice(0, 4)}********${key.slice(-4)}` : '********';
}
