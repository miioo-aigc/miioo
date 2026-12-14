/** 保留服务端中文原因和诊断行，避免上游关键词覆盖具体原因。 */
export function formatCreationTaskFailure(rawMessage, fallback) {
  const raw = String(rawMessage || '').trim();
  const lines = raw.split(/\r?\n/);
  const field = label => lines.map(line => line.trim()).find(line => line.startsWith(label + '：') || line.startsWith(label + ':'))?.slice(label.length + 1).trim();
  const reason = field('错误原因');
  const model = field('模型');
  const code = field('原因码');
  const upstream = field('上游原始信息');
  const safety = /policy|sensitive|内容安全|隐私风控|真人肖像/i.test(raw);
  const copyright = /copyright|版权/i.test(raw);
  const generic = !reason || /^(?:视频|图片)?生成失败[，,：:]?\s*(?:请稍后重试|请检查.*)?[。.]?$/.test(reason);
  const summary = !generic ? reason : safety ? '生成内容触发了内容安全限制，请修改素材或创作描述后重试'
    : copyright ? '生成内容可能涉及版权限制，请修改素材或创作描述后重试' : reason || fallback || raw;
  const original = upstream || (!reason && (safety || copyright) ? raw : '');
  return [summary && `${summary.slice(0, 800)}${summary.length > 800 ? '…' : ''}`, model && `模型：${model}`, code && `原因码：${code}`,
    original && `上游：${original.slice(0, 500)}${original.length > 500 ? '…' : ''}`].filter(Boolean).join('\n');
}
