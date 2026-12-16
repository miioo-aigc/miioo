import { MP4, QTFF, MATROSKA, WEBM, MP3, WAVE, OGG, FLAC, ADTS, Input, UrlSource } from 'mediabunny';
const FILE_FORMATS = [MP4, QTFF, MATROSKA, WEBM, MP3, WAVE, OGG, FLAC, ADTS];

/** 限制整个检查的读取量，防止无Range服务器把导出前检查变为全片下载。 */
export function budgetedCompositionFetch(fetchMedia = fetch, maximumBytes = 8 * 1024 * 1024) {
  let remaining = maximumBytes;
  return async (url, options) => {
    if (remaining <= 0) throw new Error('源窗口检查读取量达到上限');
    const response = await fetchMedia(url, { ...options, credentials: 'omit' });
    if (!response.ok || !response.body) { await response.body?.cancel(); throw new Error('源窗口检查无法读取原件'); }
    const reader = response.body.getReader();
    const stream = new ReadableStream({
      async pull(controller) {
        try {
          const { value, done } = await reader.read();
          if (done) { reader.releaseLock(); controller.close(); return; }
          remaining -= value.byteLength;
          if (remaining < 0) { await reader.cancel(); reader.releaseLock(); controller.error(new Error('源窗口检查读取量达到上限')); return; }
          controller.enqueue(value);
        } catch {
          await reader.cancel().catch(() => {});
          try { reader.releaseLock(); } catch { /* 读取完成时已释放。 */ }
          controller.error(new Error('源窗口检查读取中断'));
        }
      },
      async cancel() {
        await reader.cancel().catch(() => {});
        try { reader.releaseLock(); } catch { /* 读取完成时已释放。 */ }
      },
    });
    return new Response(stream, { status: response.status, statusText: response.statusText, headers: response.headers });
  };
}

/** 只读取封装和首尾包时间，不创建解码器、画布或模型/计算任务。 */
export async function probeCompositionMedia(url, fetchMedia, { signal } = {}) {
  const input = new Input({ formats: FILE_FORMATS, source: new UrlSource(url, {
    maxCacheSize: 2 * 1024 * 1024, parallelism: 1, fetchFn: fetchMedia,
    requestInit: { credentials: 'omit', cache: 'no-store' }, getRetryDelay: () => null,
    handleUnhandledError: () => {},
  }) });
  const abort = () => input.dispose();
  signal?.addEventListener('abort', abort, { once: true });
  try {
    signal?.throwIfAborted();
    const videos = await input.getVideoTracks();
    const audios = await input.getAudioTracks();
    // 多流选择可能与ffprobe规则不同，不作确定的越界判断。
    if (videos.length > 1 || audios.length > 1) return { unverified: true };
    const videoStart = videos[0] ? await videos[0].getFirstTimestamp() : null;
    const audioStart = audios[0] ? await audios[0].getFirstTimestamp() : null;
    const starts = [videoStart, audioStart].filter(value => value !== null);
    // 只有能确认零时间基准的简单封装才作确定诊断。
    if (!starts.length || starts.some(value => !Number.isFinite(value))
      || !starts.some(value => Math.abs(value) <= 0.000002)) return { unverified: true };
    if (starts.some(value => value < -0.000002)) {
      // 常见MP4/AAC预留编码包的PTS为负，但实际展示从0开始。
      const sampleRate = audios[0] ? await audios[0].getSampleRate() : 0;
      const aacPreroll = videos.length === 1 && Math.abs(videoStart) <= 0.000002
        && audios.length === 1 && await audios[0].getCodec() === 'aac'
        && sampleRate > 0 && audioStart >= -2048 / sampleRate - 0.000002;
      if (!aacPreroll) return { unverified: true };
    }
    const read = async track => {
      if (!track) return null;
      const start = await track.getFirstTimestamp();
      const end = await track.computeDuration({ skipLiveWait: true });
      return { start: Math.max(0, start), end };
    };
    return { video: await read(videos[0]), audio: await read(audios[0]) };
  } finally { signal?.removeEventListener('abort', abort); input.dispose(); }
}
