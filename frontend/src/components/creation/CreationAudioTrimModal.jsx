import { useEffect, useRef, useState } from 'react';
import ImageEditChrome, { ImageEditFooter } from '../image-edit/ImageEditChrome';
import MediaTrimTimeline from '../video-edit/MediaTrimTimeline';
import VideoTrimFields from '../video-edit/VideoTrimFields';
import { durationTicks, updateTrimRange } from '../video-edit/TrimRange';
import VideoCircleBadge from '../ui/VideoCircleBadge';
import { Play, Pause } from 'lucide-react';
import '../video-edit/VideoTrim.css';
import CreationAudioTrimWaveform from './CreationAudioTrimWaveform';
import { stopVoicePreview } from '../../utils/voicePreviewPlayer';

/** Local audio selection, bounded audition and WAV export. No persistent edit API is assumed. */
export default function CreationAudioTrimModal({ url, onClose, onSave }) {
  const [buffer, setBuffer] = useState(null);
  const [error, setError] = useState('');
  const [range, setRange] = useState([0, 0]);
  const [zoom, setZoom] = useState(1);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const audioRef = useRef(null);
  const savingRef = useRef(false);
  const requestRef = useRef(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    stopVoicePreview();
    const controller = new AbortController();
    let disposed = false;
    async function load() {
      try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error('音频读取失败，请重试');
        if (Number(response.headers.get('content-length')) > 32 * 1024 * 1024) throw new Error('暂支持32MB以内的音频');
        const blob = await response.blob();
        if (blob.size > 32 * 1024 * 1024) throw new Error('暂支持32MB以内的音频');
        const Context = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        const decoded = await new Context(1, 1, 22050).decodeAudioData(await blob.arrayBuffer());
        if (!decoded.duration || decoded.duration > 600) throw new Error('暂支持10分钟以内的音频');
        if (!disposed) { setBuffer(decoded); setRange([0, durationTicks(decoded.duration) / 10]); }
      } catch (cause) { if (!disposed) setError(cause.message || '音频解码失败'); }
    }
    void load();
    return () => { disposed = true; controller.abort();  };
  }, [url]);
  useEffect(() => {
    if (!playing) return;
    let frame;
    const check = () => {
      const audio = audioRef.current;
      if (audio && audio.currentTime >= range[1]) { audio.pause(); return; }
      frame = requestAnimationFrame(check);
    };
    frame = requestAnimationFrame(check);
    return () => cancelAnimationFrame(frame);
  }, [playing, range]);
  const valid = buffer && Number.isFinite(range[0]) && Number.isFinite(range[1]) && range[0] >= 0 && range[1] <= buffer.duration && range[1] - range[0] >= 0.01;
  const audition = async () => {
    const audio = audioRef.current;
    if (playing) { audio.pause(); return; }
    try { audio.currentTime = range[0]; await audio.play(); } catch { setError('试听失败，请重试'); }
  };
  const saveSelection = async () => {
    if (!valid || savingRef.current) return;
    if (!onSave) { setError('音频截取保存接口尚未接入'); return; }
    savingRef.current = true;
    setExporting(true); setError('');
    const signature = JSON.stringify([url, ...range]);
    if (requestRef.current?.signature !== signature) requestRef.current = { signature, id: crypto.randomUUID() };
    try {
      audioRef.current?.pause();
      const result = await onSave({ mode: 'audio_trim', requestId: requestRef.current.id, start_time: range[0], end_time: range[1], duration: buffer.duration });
      if (!result) throw new Error('未收到音频截取保存回执');
      closeRef.current();
    } catch (cause) { setError(cause.message || '保存失败，请重试'); }
    finally { savingRef.current = false; setExporting(false); }
  };
  const total = durationTicks(buffer?.duration || 0);
  const ticks = { start: Math.round(range[0] * 10), end: Math.min(total, Math.round(range[1] * 10)) };
  const changeRange = (edge, value) => {
    const next = updateTrimRange(ticks, edge, value, total);
    audioRef.current?.pause(); setPlaying(false);
    setRange([next.start / 10, next.end / 10]);
    if (audioRef.current) audioRef.current.currentTime = next[edge] / 10;
  };
  const seek = (value) => { if (audioRef.current) audioRef.current.currentTime = Math.max(range[0], Math.min(range[1], value)); };
  const close = () => { audioRef.current?.pause(); onClose(); };
  const reset = () => { audioRef.current?.pause(); setRange([0, total / 10]); setZoom(1); setTime(0); if (audioRef.current) audioRef.current.currentTime = 0; };
  return <ImageEditChrome title="音频截取" onClose={close} busy={exporting} zIndex={1500} compact baseWidth={960} baseHeight={440}
    footer={<ImageEditFooter onReset={reset} onClose={close} onSubmit={saveSelection} busy={exporting} disabled={!valid} label="保存" />}>
    <div className="trim-body audio-trim-body" style={{ paddingBottom: '64px', boxSizing: 'border-box', position: 'relative', justifyContent: 'center', background: 'var(--color-surface-toolbar)' }}>
      {!buffer && <p role={error ? 'alert' : 'status'} style={{ padding: '0 24px' }}>{error || '正在读取音频…'}</p>}
      <div className="trim-editor">
        <MediaTrimTimeline total={total} range={ticks} zoom={zoom} time={time} disabled={!valid || exporting} onChange={changeRange} onSeek={seek}
          preview={<div className="trim-frames"><CreationAudioTrimWaveform buffer={buffer} /></div>} />
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', marginTop: '16px', height: '40px' }}>
          <button type="button" disabled={!valid || exporting} onClick={audition} aria-label={playing ? '暂停' : '播放'}
            style={{ display: 'flex', padding: 0, border: 0, borderRadius: '50%', background: 'transparent', cursor: valid && !exporting ? 'pointer' : 'default', opacity: valid && !exporting ? 1 : 0.4 }}>
            <VideoCircleBadge size={40}>{playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}</VideoCircleBadge>
          </button>
        </div>
        {buffer && error && <p role="alert">{error}</p>}


      </div>
      <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '0 24px 16px', background: 'var(--color-surface-toolbar)' }}>
        <VideoTrimFields range={ticks} total={total} zoom={zoom} onZoom={setZoom} disabled={!valid || exporting} onChange={changeRange} />
      </div>
      <audio ref={audioRef} src={url} preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onTimeUpdate={() => { setTime(audioRef.current.currentTime); if (audioRef.current.currentTime >= range[1]) audioRef.current.pause(); }} />
    </div>
  </ImageEditChrome>;
}
