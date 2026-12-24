/** 素材箱封面：可视时优先小图，逐级失败后才挂载原图或视频首帧。 */
import { useCallback, useEffect, useRef, useState } from 'react';
import ListLoading from '../feedback/ListLoading';
import { compositionAssetCoverUrls } from '../../utils/CompositionAssetCover';
import { compositionMediaSource } from '../../utils/CompositionMediaSource';

function CoverAttempt({ url, frame, onFailure }) {
  const ref = useRef(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (loaded) return;
    const element = ref.current;
    const timer = setTimeout(() => {
      if (frame ? element.readyState >= 2 : element.naturalWidth > 0) setLoaded(true);
      else onFailure();
    }, frame ? 30000 : 12000);
    return () => clearTimeout(timer);
  }, [loaded, frame, onFailure]);
  const props = { ref, src: url, onError: onFailure, className: `h-full w-full object-contain ${loaded ? '' : 'invisible'}` };
  return <>
    {frame ? <video {...props} muted playsInline preload="auto"
      onLoadedMetadata={e => {
        const video = e.currentTarget;
        if (video.readyState < 2 && video.duration > 0.1) video.currentTime = 0.05;
      }} onLoadedData={() => setLoaded(true)} onCanPlay={() => setLoaded(true)} />
      : <img {...props} alt="" decoding="async" onLoad={() => setLoaded(true)} />}
    {!loaded && <span className="absolute inset-0 flex items-center justify-center"><ListLoading /></span>}
  </>;
}

function CoverSession({ covers, source, video }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const urls = source ? [...covers, source] : covers;
  const count = urls.length;
  const advance = useCallback(() => {
    const next = attempt + 1;
    setWaiting(next === count || next === count * 2);
    setAttempt(next);
  }, [attempt, count]);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setWaiting(false), attempt === count ? 2500 : 6000);
    return () => clearTimeout(timer);
  }, [waiting, attempt, count]);
  useEffect(() => {
    if (!globalThis.IntersectionObserver) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: '80px' });
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  const ready = visible || !globalThis.IntersectionObserver;
  const index = count ? attempt % count : 0;
  const url = urls[index];
  return <span ref={ref} className="relative flex h-full w-full items-center justify-center">
    {!ready || !url ? <span className="text-text-hint text-font-size-12">{video ? '视频' : '图片'}</span>
      : waiting ? <ListLoading />
      : attempt < count * 3 ? <CoverAttempt key={attempt} url={url} frame={video && index === covers.length} onFailure={advance} />
        : <button type="button" className="relative z-10 text-brand-main text-font-size-12" onKeyDown={e => e.stopPropagation()}
          onClick={e => { e.stopPropagation(); setAttempt(0); }}>重试封面</button>}
  </span>;
}

export default function AssetCover({ asset }) {
  const covers = compositionAssetCoverUrls(asset);
  const source = compositionMediaSource(asset);
  const video = asset.asset_type === 'video';
  return <CoverSession key={JSON.stringify([covers, source, video])} covers={covers} source={source} video={video} />;
}
