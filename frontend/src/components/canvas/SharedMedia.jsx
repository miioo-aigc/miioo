import { useEffect, useRef, useState } from 'react';
import { paintShareFrame } from './ShareMediaQueue';
import { LoaderCircle, Play, RotateCw } from 'lucide-react';
import VideoCircleBadge from '../ui/VideoCircleBadge';
import { coverStyle } from '../../utils/CompositionTransform';

export default function SharedMedia({ data, src, original, poster }) {
  const { queue, measure, mediaType, asset } = data;
  const video = mediaType === 'video';
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState('waiting');
  const [playback, setPlayback] = useState('idle');
  const frame = useRef(null);
  const [noPoster, setNoPoster] = useState(false);
  const player = useRef(null);
  const release = useRef(null);
  const url = attempt % 2 && original ? original : src;
  const cover = video && !noPoster && poster;
  useEffect(() => {
    const finish = queue(() => setPhase('loading'));
    release.current = finish;
    return finish;
  }, [queue, attempt]);
  function retry(next) {
    setPlayback('idle');
    setPhase('waiting');
    setAttempt(next);
  }
  useEffect(() => {
    if (phase !== 'error' || attempt >= 3) return;
    const timer = setTimeout(() => retry(attempt + 1), 1000 * 2 ** attempt);
    return () => clearTimeout(timer);
  }, [phase, attempt]);
  function finish(status) {
    release.current?.();
    setPhase(status);
  }
  function loaded(event) {
    const image = event.currentTarget;
    if (data.nodeType !== 'clip') measure(image.naturalWidth, image.naturalHeight);
    finish('ready');
  }
  function dimensions(event) {
    const el = event.currentTarget;
    measure(el.videoWidth, el.videoHeight);
  }
  function capture(event) {
    const el = event.currentTarget;
    if (!frame.current || !el.videoWidth || !el.videoHeight || el.readyState < 2) return;
    try {
      paintShareFrame(frame.current, el);
      dimensions(event);
      finish('ready');
    } catch { finish('error'); }
    el.removeAttribute('src');
    el.load();
  }
  function play() {
    const el = player.current;
    if (!el || playback === 'pending') return;
    setPlayback('pending');
    el.src = playback === 'error' && original ? original : url;
    el.play().catch(() => setPlayback('error'));
  }
  const failed = phase === 'error';
  const ready = phase === 'ready';
  const show = phase !== 'waiting' && !failed;
  const imageStyle = data.nodeType === 'clip' ? { borderRadius: 0, ...coverStyle(data.coverTransform) } : undefined;
  return <div className="canvas-video relative flex size-full items-center justify-center">
    {show && (!video || cover) && <img className="canvas-node__media" draggable={false} hidden={playback === 'playing'}
      style={imageStyle} alt={video ? '视频封面' : asset.title || '画布图片'} src={cover || url} onLoad={loaded}
      onError={() => video && url ? setNoPoster(true) : finish('error')} />}
    {show && video && !cover && <canvas ref={frame} className="canvas-node__media" hidden={playback === 'playing'} />}
    {show && video && !cover && !ready && <video hidden muted playsInline src={url} preload="auto"
      onLoadedMetadata={dimensions} onLoadedData={capture} onCanPlay={capture}
      onError={event => { if (event.currentTarget.hasAttribute('src')) finish('error'); }} />}
    {video && ready && url && <video ref={player} className="canvas-node__media nodrag nopan nowheel"
      style={{ position: 'absolute', inset: 0, display: playback === 'playing' ? 'block' : 'none' }}
      playsInline controls preload="none" onLoadedMetadata={dimensions} onResize={dimensions}
      onPlaying={() => setPlayback('playing')} onError={() => setPlayback('error')} />}
    {failed ? <button type="button" className="canvas-video__play nodrag nopan" title="素材暂不可用，重新加载" aria-label="重新加载素材" onClick={() => retry(0)}><RotateCw size={20}/></button>
      : !ready ? <LoaderCircle className="absolute animate-spin" aria-label="正在加载" />
        : video && url && playback !== 'playing' && <button type="button" className="canvas-video__play nodrag nopan"
          aria-label={playback === 'error' ? '重试播放' : '播放视频'} title={playback === 'error' ? '重试播放' : '播放视频'} onClick={play}>
          <VideoCircleBadge size={32}>{playback === 'pending' ? <LoaderCircle className="animate-spin" size={16}/> : playback === 'error' ? <RotateCw size={16}/> : <Play size={16} fill="currentColor" />}</VideoCircleBadge></button>}
  </div>;
}
