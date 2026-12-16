/** 只读检查源窗口；不根据容器总时长推测单独音视频流，也不改写草稿。 */
export function compositionSourceRequirements(timeline = [], trackSettings = []) {
  return timeline.flatMap((item, index) => {
    if (!['audio', 'video'].includes(item.kind)) return [];
    const track = trackSettings.find(value => value.kind === item.kind && value.index === item.track);
    if (item.hidden || track?.hidden) return [];
    return [{ assetId: item.assetId, kind: item.kind, index: index + 1,
      start: item.sourceStartSeconds ?? 0, duration: item.durationSeconds, speed: item.speed ?? 1,
      useSourceEnd: item.kind === 'audio' && item.useSourceEnd === true }];
  });
}

export function inspectCompositionSourceWindows(requirements, measurements) {
  const byAsset = new Map(measurements.map(item => [item.assetId, item]));
  const issues = [];
  const unverified = [];
  for (const item of requirements) {
    const measured = byAsset.get(item.assetId);
    const range = measured?.[item.kind];
    // 多流或无法确定时间基准时只登记未核实，不当作不可用资产。
    if (!measured || measured.unverified || range === undefined) { unverified.push(item); continue; }
    if (range === null) { issues.push({ ...item, reason: 'missing_stream' }); continue; }
    if (![range.start, range.end].every(Number.isFinite) || range.end <= range.start) { unverified.push(item); continue; }
    const requestedEnd = item.start + item.duration * item.speed;
    // 浏览器解析与服务端探测并非同一实现；只拦截明显超出，不对临界误差作肯定诊断。
    const tolerance = 0.05;
    if (item.start >= range.end || (!item.useSourceEnd && (requestedEnd <= range.start || requestedEnd > range.end + tolerance))) {
      issues.push({ ...item, reason: 'source_window', actualStart: range.start, actualEnd: range.end, requestedEnd });
    } else if (!item.useSourceEnd && requestedEnd > range.end + 0.000002) {
      // 保留小幅尾差的实测证据；未拦截不代表与后端严格窗口规则一致。
      unverified.push({ ...item, reason: 'stream_end_difference', actualStart: range.start,
        actualEnd: range.end, requestedEnd, overrunSeconds: requestedEnd - range.end });
    }
  }
  return { issues, unverified };
}

export function compositionSourceIssueMessage(issue) {
  const stream = issue.kind === 'audio' ? '音频流' : '视频流';
  const label = '时间线第' + issue.index + '项（' + stream + '，素材 ' + issue.assetId + '）';
  if (issue.reason === 'missing_stream') return label + '未检测到对应媒体流。请核对原件；没有修改或删除该片段';
  const seconds = value => Number(value.toFixed(6));
  return label + '请求源区间 ' + seconds(issue.start) + '～' + seconds(issue.requestedEnd)
    + ' 秒，原片检查范围为 ' + seconds(issue.actualStart) + '～' + seconds(issue.actualEnd)
    + ' 秒。请核对该片段的裁剪和倍速，未自动截短';
}
