import { useEffect, useRef, useState } from 'react';

import { getVoicePreviewClock } from '../../utils/voicePreviewPlayer';
import { buildAudioLevels, getAudioBars } from '../canvas/CanvasAudioWaveform';

/** Full-track peaks decoded from actual audio; unavailable analysis stays a flat baseline. */
export default function CreationAudioTrack({ compact = false, url, playing, playbackKey, audioRef, barWidth }) {
  const trackRef = useRef(null);
  const [analysis, setAnalysis] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    let disposed = false;
    async function decode() {
      try {
        const Context = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (!Context) return;
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok || Number(response.headers.get('content-length')) > 32 * 1024 * 1024) return;
        const reader = response.body?.getReader();
        if (!reader) return;
        const chunks = []; let total = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > 32 * 1024 * 1024 || disposed) { await reader.cancel(); return; }
          chunks.push(value);
        }
        const bytes = new Uint8Array(total); let offset = 0;
        for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
        if (disposed) return;
        const audio = await new Context(1, 1, 22050).decodeAudioData(bytes.buffer);
        if (disposed || audio.duration > 600) return;
        const peaks = Array.from({ length: 48 }, (_, index) => {
          const start = Math.floor(index * audio.length / 48);
          const end = Math.floor((index + 1) * audio.length / 48);
          let energy = 0;
          for (let channel = 0; channel < audio.numberOfChannels; channel++) {
            const samples = audio.getChannelData(channel);
            for (let i = start; i < end; i++) energy += samples[i] ** 2;
          }
          return Math.sqrt(energy / Math.max(1, (end - start) * audio.numberOfChannels));
        });
        const max = Math.max(0.01, ...peaks);
        setAnalysis({ peaks: peaks.map(value => value / max), duration: audio.duration, live: buildAudioLevels(audio) });
      } catch { /* Analysis failure never blocks native playback. */ }
    }
    void decode();
    return () => { disposed = true; controller.abort(); };
  }, [url]);
  useEffect(() => {
    if (!playing || !analysis) return;
    let frame = 0;
    let lastPaint = -Infinity;
    const paint = (timestamp) => {
      const audio = audioRef?.current;
      const clock = audio ? { playing: !audio.paused && !audio.ended, time: audio.currentTime, volume: audio.muted ? 0 : audio.volume } : getVoicePreviewClock(playbackKey);
      if (timestamp - lastPaint >= 33 && !document.hidden) {
        const elements = trackRef.current?.children;
        if (elements) {
          const bars = getAudioBars(clock?.playing ? analysis.live : null, clock?.time ?? 0, elements.length);
          bars.forEach((height, index) => {
            elements[index].style.height = (2 + (height - 3) * 2.7 * (clock?.volume ?? 0)) + 'px';
          });
        }
        lastPaint = timestamp;
      }
      frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [playing, analysis, playbackKey, audioRef]);
  const current = analysis;
  return <div ref={trackRef} className="pointer-events-none relative flex h-full min-w-0 flex-1 items-center gap-[2px]" style={{ justifyContent: 'center' }} aria-label={current ? '真实音频波形' : '音频波形暂不可用'}>
    {(current?.peaks || Array(48).fill(0)).map((peak, index) => <span key={index} style={{ flex: 1, minWidth: 0, maxWidth: barWidth, height: 2 + peak * (compact ? 22 : 46), borderRadius: 2, background: 'linear-gradient(to top, #35778c, #62e0e6)', opacity: playing ? 1 : 0.65, boxShadow: playing ? '0 0 8px #2dc3e133' : 'none', transition: 'opacity 180ms, box-shadow 180ms' }} />)}
  </div>;
}
