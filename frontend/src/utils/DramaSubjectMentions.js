/** 复用参考前端355ca756的主体编号解析、原子序列化与唯一名称回写。 */
import { buildVideoPromptMentions } from './storyboardPromptBindingRepair.js';
const SUBJECT_MENTION_PATTERN = /@\[([^[\]\r\n]+)\]/g;

function lookupDramaSubject(subjects, id) {
  if (!subjects || !id) return undefined;
  return subjects.get(id) ?? subjects.get(id.toLowerCase());
}

export function buildDramaSubjectMap(subjects = []) {
  const map = new Map();
  for (const subject of subjects) {
    if (!subject?.id) continue;
    map.set(subject.id, subject);
    const lower = String(subject.id).toLowerCase();
    if (lower !== subject.id && !map.has(lower)) map.set(lower, subject);
  }
  return map;
}

export function parseDramaSubjectMentions(text, subjects) {
  const source = String(text ?? '');
  if (!source) return [];
  const segments = [];
  const pushText = (chunk) => {
    if (!chunk) return;
    const last = segments[segments.length - 1];
    if (last?.kind === 'text') last.text += chunk;
    else segments.push({ kind: 'text', text: chunk });
  };
  let cursor = 0;
  for (const match of source.matchAll(SUBJECT_MENTION_PATTERN)) {
    const start = match.index;
    if (start > cursor) pushText(source.slice(cursor, start));
    const subject = lookupDramaSubject(subjects, match[1]);
    if (subject?.name) {
      segments.push({
        kind: 'mention',
        id: subject.id,
        name: subject.name,
        type: subject.type || 'char',
      });
    } else {
      // 主体列表可能晚于分镜返回。保留原编号，避免编辑其他文字时把占位写回正文。
      segments.push({ kind: 'mention', id: match[1], name: '〔待确认主体〕', type: 'unknown' });
    }
    cursor = start + match[0].length;
  }
  if (cursor < source.length) pushText(source.slice(cursor));
  return segments;
}

export function findActiveMentionQuery(textBeforeCaret) {
  const source = String(textBeforeCaret ?? '');
  const atIndex = source.lastIndexOf('@');
  if (atIndex === -1) return null;
  const query = source.slice(atIndex + 1);
  if (/[\s[\]]/.test(query)) return null;
  return { start: atIndex, query };
}

export function serializeSubjectMentionEditor(root) {
  const parts = [];
  const walk = (node) => {
    if (!node) return;
    if (node.nodeType === 3) {
      parts.push(node.textContent ?? '');
      return;
    }
    if (node.nodeType !== 1) return;
    const subjectId = node.dataset?.subjectId;
    if (subjectId) {
      parts.push(`@[${subjectId}]`);
      return;
    }
    const tag = String(node.tagName || '').toUpperCase();
    if (tag === 'BR') {
      parts.push('\n');
      return;
    }
    const isBlock = tag === 'DIV' || tag === 'P';
    if (isBlock && parts.length > 0) parts.push('\n');
    const children = Array.from(node.childNodes ?? []);
    for (const child of children) {
      if (isBlock && children.length === 1 && child.nodeType === 1 && String(child.tagName || '').toUpperCase() === 'BR') {
        continue;
      }
      walk(child);
    }
  };
  for (const child of Array.from(root?.childNodes ?? [])) walk(child);
  return parts.join('').replace(/\r\n?/g, '\n');
}

export function writeDramaPrompt(prompt, subjects) {
  if (prompt == null) return prompt;
  const mentions = new Map(buildVideoPromptMentions(prompt, subjects).map(({ display, subject_id }) => [display, subject_id]));
  if (!mentions.size) return prompt;
  const tokens = [...mentions.keys()].sort((left, right) => right.length - left.length)
    .map(token => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return prompt.replace(new RegExp(`(${tokens.join('|')})(?![A-Za-z0-9_])`, 'g'),
    token => `@[${mentions.get(token)}]`);
}

export function showDramaPrompt(prompt, subjects) {
  return prompt?.replace(SUBJECT_MENTION_PATTERN, (original, id) => {
    const subject = lookupDramaSubject(subjects, id);
    return subject?.name ? `@${subject.name}` : '〔待确认主体〕';
  });
}

