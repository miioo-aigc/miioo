import { useEffect, useRef, useState } from 'react';
import { ChevronUp, ChevronDown } from 'lucide-react';
import ImageEditChrome, { ImageEditFooter } from '../image-edit/ImageEditChrome';
import Slider from '../ui/Slider';
import TextField from '../ui/TextField';
import '../video-edit/VideoTrim.css';
import CreationAudioPlayButton from './CreationAudioPlayButton';
import CreationAudioTrack from './CreationAudioTrack';
import { stopVoicePreview } from '../../utils/voicePreviewPlayer';

/** Whole-track pitch-preserving audition; persistence is delegated to the host. */
export default function CreationAudioSpeedModal({ url, onClose, onSave }) {
  const audioRef = useRef(null);
  const savingRef = useRef(false);
  const requestRef = useRef(null);
  const [rate, setRate] = useState(1);
  const [rateDraft, setRateDraft] = useState(null);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => { stopVoicePreview(); }, []);
  useEffect(() => {
    const audio = audioRef.current;
    audio.preservesPitch = true;
    audio.playbackRate = rate;
  }, [rate]);
  const changeRate = value => {
    audioRef.current?.pause();
    setRate(Math.round(Math.max(0.5, Math.min(3, value)) * 100) / 100);
    setRateDraft(null); setError('');
  };
  const commitRate = () => {
    if (rateDraft === null) return;
    const value = Number(rateDraft);
    if (rateDraft.trim() && Number.isFinite(value)) changeRate(value);
    else setRateDraft(null);
  };
  const toggle = async () => {
    const audio = audioRef.current;
    if (!audio.paused) { audio.pause(); return; }
    if (audio.ended) audio.currentTime = 0;
    try { stopVoicePreview(); await audio.play(); setError(''); }
    catch { setError('试听失败，请重试'); }
  };
  const save = async () => {
    if (savingRef.current || failed || !duration || rate === 1) return;
    if (duration > 600) { setError('请选择 10 分钟以内的音频'); return; }
    if (!onSave) { setError('音频变速保存接口尚未接入'); return; }
    const signature = JSON.stringify([url, rate]);
    if (requestRef.current?.signature !== signature) requestRef.current = { signature, id: crypto.randomUUID() };
    savingRef.current = true; setSaving(true); setError(''); audioRef.current?.pause();
    try {
      const result = await onSave({ mode: 'audio_speed', requestId: requestRef.current.id, speed: rate, preserve_pitch: true, duration });
      if (!result) throw new Error('未收到音频变速保存回执');
      onClose();
    } catch (cause) { setError(cause.message || '保存失败，请重试'); }
    finally { savingRef.current = false; setSaving(false); }
  };
  const close = () => { audioRef.current?.pause(); onClose(); };
  const available = duration > 0 && !failed;
  return <ImageEditChrome title="音频变速" onClose={close} busy={saving} zIndex={1500} compact baseWidth={720} baseHeight={440}
    footer={<ImageEditFooter leading={available ? duration.toFixed(1) + '秒 → ' + (duration / rate).toFixed(1) + '秒' : failed ? '音频加载失败，请关闭后重试' : '正在读取音频…'} onReset={() => changeRate(1)} onClose={close} onSubmit={save} busy={saving} disabled={!available || rate === 1} label="保存" />}>
    <div className="flex h-full flex-col items-center justify-center gap-[20px] px-[24px] text-[14px] text-text-secondary" style={{ background: 'var(--color-surface-toolbar)' }}>
      <div className="flex h-[148px] w-[280px] max-w-full shrink-0 items-center gap-[8px]">
        <CreationAudioPlayButton playing={playing} disabled={!available || saving} onClick={toggle} />
        <CreationAudioTrack url={url} audioRef={audioRef} playing={playing} barWidth={3} />
      </div>
      <div className="relative top-[28px] flex w-full max-w-[560px] items-center gap-[16px]">
        <span className="shrink-0 text-[14px]">0.5×</span><Slider aria-label="变速倍率" min={0.5} max={3} step={0.05} value={rate} disabled={!available || saving} onChange={event => changeRate(Number(event.target.value))} /><span className="shrink-0 text-[14px]">3.0×</span>
        <TextField aria-label="变速倍率数值" type="number" min={0.5} max={3} step={0.05}
          value={rateDraft ?? rate.toFixed(2)} disabled={!available || saving}
          wrapperClassName="[&>div]:pr-[6px]" wrapperStyle={{ width: '96px', flexShrink: 0 }} height={32}
          inputClassName="trim-duration-input" style={{ outline: 'none', boxShadow: 'none', fontSize: '14px', paddingRight: '4px' }}
          onChange={event => {
            const text = event.target.value;
            setRateDraft(text);
            const value = Number(text);
            if (text.trim() && Number.isFinite(value) && value >= 0.5 && value <= 3) {
              audioRef.current?.pause(); setRate(value); setError('');
            }
          }}
          onBlur={commitRate} onKeyDown={event => {
            if (event.key === 'Enter') { event.preventDefault(); commitRate(); }
            if (event.key === 'Escape') { event.stopPropagation(); setRateDraft(null); }
          }}
          suffix={<><span>×</span><div className="trim-steppers" style={{ marginLeft: '4px', flexShrink: 0 }}>
            <button type="button" aria-label="增加0.05倍" disabled={!available || saving || rate >= 3} onMouseDown={event => event.preventDefault()} onClick={() => changeRate(rate + 0.05)}><ChevronUp size={12} /></button>
            <button type="button" aria-label="减少0.05倍" disabled={!available || saving || rate <= 0.5} onMouseDown={event => event.preventDefault()} onClick={() => changeRate(rate - 0.05)}><ChevronDown size={12} /></button>
          </div></>} />
      </div>
      {error && <p role="alert">{error}</p>}
      <audio ref={audioRef} src={url} preload="metadata" onLoadedMetadata={event => { const value = event.currentTarget.duration; if (Number.isFinite(value) && value > 0) setDuration(value); else setFailed(true); }} onError={() => setFailed(true)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
    </div>
  </ImageEditChrome>;
}
