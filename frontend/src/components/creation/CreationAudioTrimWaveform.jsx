import { useEffect, useRef } from 'react';

/** Static full-track waveform: each narrow bar represents its actual time interval. */
export default function CreationAudioTrimWaveform({ buffer }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const draw = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return;
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      const ctx = canvas.getContext('2d');
      ctx.scale(ratio, ratio);
      ctx.clearRect(0, 0, width, height);
      if (!buffer) return;
      const count = Math.max(1, Math.floor(width / 4));
      const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
      const peaks = Array.from({ length: count }, (_, index) => {
        const start = Math.floor(index * buffer.length / count);
        const end = Math.floor((index + 1) * buffer.length / count);
        let energy = 0;
        for (const samples of channels) for (let i = start; i < end; i++) energy += samples[i] ** 2;
        return Math.sqrt(energy / Math.max(1, (end - start) * channels.length));
      });
      const max = Math.max(0.01, ...peaks);
      const gradient = ctx.createLinearGradient(0, height, 0, 0);
      gradient.addColorStop(0, '#35778c'); gradient.addColorStop(1, '#62e0e6');
      ctx.fillStyle = gradient;
      peaks.forEach((peak, i) => {
        const barHeight = Math.max(2, peak / max * (height - 12));
        ctx.fillRect(i * width / count, (height - barHeight) / 2, 2, barHeight);
      });
    };
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    draw();
    return () => observer.disconnect();
  }, [buffer]);
  return <canvas ref={canvasRef} aria-label="截取时间轴真实音频波形" style={{ display: 'block', width: '100%', height: '100%' }} />;
}
