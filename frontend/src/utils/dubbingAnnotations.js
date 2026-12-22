import { getAuthSessionUserId } from '../api/request.js';
import { dubbingSubmission } from './dubbingSubmission.js';

// 接口只接收合成正文。本标签页仅保存标注位置，不另存用户台词。
const key = (owner, id) => `miioo:dubbing:v1:${JSON.stringify([owner, id])}`;
function fingerprint(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash, 31) + text.charCodeAt(i) | 0;
  return `${text.length}:${hash}`;
}

export function rememberDubbing(ids, original, owner = getAuthSessionUserId()) {
  if (!owner || !original) return;
  const ranges = [];
  const text = dubbingSubmission(original, [], ranges).text;
  if (!ranges.length) return;
  const data = JSON.stringify({ check: fingerprint(text), ranges });
  try {
    for (const id of ids) if (id) sessionStorage.setItem(key(owner, id), data);
  } catch { /* 存储不可用时不阻塞生成。 */ }
}

export function restoreDubbing(ids, text, owner = getAuthSessionUserId()) {
  if (!owner || !text || typeof text !== 'string') return text;
  for (const id of ids) {
    if (!id) continue;
    try {
      const data = JSON.parse(sessionStorage.getItem(key(owner, id)));
      if (!data || data.check !== fingerprint(text)) continue;
      let cursor = 0, original = '';
      for (const [start, end, emotion] of data.ranges) {
        if (start < cursor || end < start || end > text.length) return text;
        original += text.slice(cursor, start) + `{${emotion}}${text.slice(start, end)}{/${emotion}}`;
        cursor = end;
      }
      original += text.slice(cursor);
      if (dubbingSubmission(original, []).text === text) return original;
    } catch { /* 旧记录不可用时保留接口原文。 */ }
  }
  return text;
}
