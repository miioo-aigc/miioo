import AsyncImagePreview from '../AsyncImagePreview';
import { getCanvasOriginalImage } from './CanvasMediaSources.js';
import { rememberPreviewPlayback, videoSource } from './CanvasVideoRecovery';
import { useCanvasMediaRelease } from './UseCanvasPreview';
import { useMediaPlayback } from '../../hooks/useMediaPlayback';
import MediaLoadStatus from '../feedback/MediaLoadStatus';
import { useEffect, useMemo, useRef, useState } from 'react';
import { imageResolver, canRefresh, needsRefresh } from './CanvasPreviewRefresh';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

function getPreviewUrl(asset) {
  return getCanvasOriginalImage(asset) || '';
}

export default function CanvasMediaPreview({ asset, nodeType, playback, onClose, refresh }) {
  const resolveSrc = useMemo(() => imageResolver(asset, refresh, true), [asset, refresh]);
  const isVideo = nodeType === 'video' && asset?.asset_type !== 'image' && asset?.asset_type !== 'audio';
  const source = isVideo && videoSource(asset);
  const url = source && source !== asset.url ? source : getPreviewUrl(asset);

  useEffect(() => {
    if (!asset) return undefined;
    document.dispatchEvent(new Event('canvas-media-preview-open'));
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [asset, onClose]);

  if (!asset || !url) return null;
  return createPortal(
    <div className="canvas-media-preview" role="dialog" aria-modal="true" aria-label={`${isVideo ? '视频' : '图片'}详情预览`} onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose?.();
    }}>
      <button type="button" className="canvas-media-preview__close" aria-label="关闭详情预览" title="关闭" onClick={onClose}>
        <X size={20} strokeWidth={1.5} />
      </button>
        {isVideo
          ? <VideoSession key={url} asset={asset} url={url} refresh={refresh} playback={playback} onClose={onClose} />
          : <AsyncImagePreview plain resolveSrc={resolveSrc} recoverOnce={!!resolveSrc} onMouseDown={event => { if (event.target === event.currentTarget) onClose?.(); }} src={url} alt={asset.name || '图片详情预览'} style={{ width: '80vw', height: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }} imageStyle={{ width: 'auto', height: 'auto', maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />}
    </div>,
    document.body,
  );
}

function VideoSession({ asset, url, refresh, playback, onClose }) {
  const renewable = canRefresh(asset, refresh) && !/^(blob|data):/.test(url);
  const [attempt, setAttempt] = useState(() => renewable && needsRefresh(asset, url) ? 1 : 0);
  const [result, setResult] = useState(null);
  const position = useRef(playback);
  useEffect(() => {
    if (!attempt) return;
    let active = true;
    Promise.resolve().then(() => refresh(asset, 'video')).catch(() => null).then(view => {
      if (active) setResult({ attempt, view });
    });
    return () => { active = false; };
  }, [attempt, asset, refresh]);
  const retry = () => setAttempt(value => value + 1);
  if (attempt && result?.attempt !== attempt) return <span role="status">视频加载中</span>;
  const view = attempt ? result.view : asset;
  const src = attempt ? view?.url : url;
  if (!src || (renewable && needsRefresh(view, src))) return <button type="button" onClick={retry}>视频加载失败，点击重试</button>;
  return <PreviewVideo key={attempt} asset={view} url={src} poster={view.posterUrl || view.poster_url} playback={position.current} onClose={onClose}
    onRetry={renewable ? retry : undefined} onError={renewable && !attempt ? event => {
      const video = event.currentTarget;
      if (video.currentTime) position.current = { time: video.currentTime, muted: video.muted, volume: video.volume };
      retry();
    } : undefined} />;
}

function PreviewVideo({ asset, url, poster, playback, onClose, onRetry, onError }) {
  const ref = useRef(null);
  useCanvasMediaRelease(ref, true);
  const initialized = useRef(false);
  useEffect(() => { if (ref.current) ref.current.volume = playback?.volume ?? 1; }, [playback?.volume]);
  const media = useMediaPlayback(ref, url, { autoPlay: true, mutedFallback: true });
  return <div onMouseDown={event => { if (event.target === event.currentTarget) onClose?.(); }} style={{ position: 'relative', width: '80vw', height: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    <video ref={ref} onError={onError} className="canvas-media-preview__media" src={url} poster={poster} controls muted={playback?.muted ?? false} playsInline onPlaying={() => rememberPreviewPlayback(asset, url)} onLoadedMetadata={event => {
      if (initialized.current) return;
      initialized.current = true;
      event.currentTarget.currentTime = playback?.time || 0;
      event.currentTarget.volume = playback?.volume ?? 1;
    }} />
    <MediaLoadStatus {...media} onPause={media.pause} onRetry={onRetry || media.retry} onPlay={() => media.play()} />
  </div>;
}
