// 只转换提交正文，草稿仍保留可编辑的分段标记。
export function dubbingSubmission(prompt, supportedEmotions, ranges = [], supportsSegmentedSynthesis) {
  const emotions = new Set();
  let removed = 0;
  const text = prompt.replace(/\{(happy|sad|angry|fearful|disgusted|surprised|calm|fluent)\}([\s\S]*?)\{\/\1\}/g, (match, key, content, offset) => {
    ranges?.push([offset - removed, offset - removed + content.length, key]);
    removed += match.length - content.length;
    emotions.add(key);
    return content;
  });
  if (!emotions.size) return { text };
  if (![...emotions].every(key => supportedEmotions?.includes(key))) return { text, warning: '当前模型不支持所选情绪，请切换模型或移除标注' };
  const segments = [];
  let cursor = 0;
  for (const [start, end, emotion] of ranges) {
    if (start > cursor) segments.push({ text: text.slice(cursor, start) });
    if (end > start) segments.push({ text: text.slice(start, end), emotion });
    cursor = end;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor) });
  if (segments.length === 1) return { text, emotion: segments[0].emotion };
  if (supportsSegmentedSynthesis !== true) return { text, warning: '当前模型不支持分段情绪，请切换模型或移除标注' };
  return { text, segments };
}

export function annotatedSpeech(segments) {
  return segments.map(({ text, emotion }) => emotion ? `{${emotion}}${text}{/${emotion}}` : text).join('');
}
