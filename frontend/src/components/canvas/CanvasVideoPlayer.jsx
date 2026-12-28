/**
 * 视频节点：单击选中自动播放、原生控制条、媒体恢复及独立拖动区域。
 * 2026-11-11：区分单击选中和拖动选中，拖动不触发自动播放；失活仍暂停。
 */
import { useEffect, useRef } from 'react';
import { useStore } from '@xyflow/react';
import { LoaderCircle, Play, RotateCw } from 'lucide-react';
import { useVideoRecovery } from './UseVideoRecovery';
import { videoSource } from './CanvasVideoRecovery';
import { useMediaPlayback } from '../../hooks/useMediaPlayback';
import AsyncImagePreview from '../AsyncImagePreview';
import VideoCircleBadge from '../ui/VideoCircleBadge';
import { hasMultipleCanvasNodesSelected, watchCanvasPlayback } from './CanvasVideoInteraction';
import { useCanvasVideoAutoplay } from './UseCanvasVideoAutoplay';
import { hasBlockingDialog } from './CanvasModalGuard';
import { useCanvasPreview, useCanvasMediaRelease } from './UseCanvasPreview';

export default function CanvasVideoPlayer({ src, poster, refreshSource, asset, active: requestedActive = false }) {
  const multiSelected = useStore(hasMultipleCanvasNodesSelected);
  const active = requestedActive && !multiSelected;
  const videoRef = useRef(null);
  const [containerRef, mounted] = useCanvasPreview(active, videoRef);
  const media = useMediaPlayback(videoRef, mounted ? src : undefined, { deferred: true });
  useEffect(() => {
    const video = videoRef.current;
    if (!mounted || poster || !video || video.hasAttribute('src')) return;
    const url = videoSource(asset);
    if (url) video.src = url;
  }, [mounted, poster, asset]);
  useCanvasMediaRelease(videoRef, mounted);
  const { pause, play, retry } = useVideoRecovery(media, videoRef, refreshSource, asset);
  const playing = media.status === 'playing';
  const loading = media.status === 'loading';
  const failed = media.status === 'error';
  const centerActionLabel = failed ? '重新加载视频' : loading ? '正在加载，点击取消等待' : '播放视频';
  useCanvasVideoAutoplay(videoRef, containerRef, active, src, play, pause);
  useEffect(() => {
    if (multiSelected) pause();
  }, [multiSelected, pause]);
  const manualWatch = useRef(null);
  useEffect(() => {
    const dispose = active ? watchCanvasPlayback(true, containerRef, pause) : null;
    return () => {
      dispose?.();
      manualWatch.current?.();
      manualWatch.current = null;
    };
  }, [active, containerRef, pause, mounted, src]);
  // 中央按钮沿用真实点击手势发起播放（不受自动播放策略限制），点击继续冒泡让卡片进入激活态。
  const startFromCenterButton = () => {
    if (hasBlockingDialog()) return;
    if (!active && videoRef.current) {
      manualWatch.current?.();
      manualWatch.current = loading ? null : watchCanvasPlayback(false, containerRef, pause);
    }
    if (failed) { retry(); return; }
    if (loading) { pause(); return; }
    const video = videoRef.current;
    if (!video) return;
    video.muted = false;
    void play();
  };
  return <div ref={containerRef} className="canvas-video">
    {mounted && <video ref={videoRef} className="canvas-node__media nodrag nopan nowheel" poster={poster} controls={active} playsInline preload={poster ? 'none' : 'metadata'} onPlay={multiSelected ? pause : undefined} />}
    {mounted && poster && media.status === 'idle' && <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}><AsyncImagePreview plain decorative src={poster} /></div>}
    <div className="canvas-video__drag-surface" data-controls={active ? 'true' : undefined} aria-hidden="true" />
    {!playing && <button type="button" disabled={multiSelected} className="canvas-video__play nodrag nopan" onClick={startFromCenterButton} aria-label={centerActionLabel} title={centerActionLabel}>
      <VideoCircleBadge size={32}>{loading ? <LoaderCircle size={16} className="animate-spin" /> : failed ? <RotateCw size={16} /> : <Play size={16} fill="currentColor" />}</VideoCircleBadge>
    </button>}
  </div>;
}
