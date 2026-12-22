// 只转换提交正文，草稿仍保留可编辑的分段标记。
export function dubbingSubmission(prompt, supportedEmotions, ranges) {
  const emotions = new Set();
  let removed = 0;
  const text = prompt.replace(/\{(happy|sad|angry|fearful|disgusted|surprised|calm|fluent)\}([\s\S]*?)\{\/\1\}/g, (match, key, content, offset) => {
    ranges?.push([offset - removed, offset - removed + content.length, key]);
    removed += match.length - content.length;
    emotions.add(key);
    return content;
  });
  if (!emotions.size) return { text };
  if (emotions.size > 1) return { text, warning: '暂不支持分段情绪，本次将使用默认情绪生成' };
  const [emotion] = emotions;
  if (!supportedEmotions?.includes(emotion)) return { text, warning: '当前配音入口或模型不支持所选情绪，本次将使用默认情绪生成' };
  return { text, emotion };
}
