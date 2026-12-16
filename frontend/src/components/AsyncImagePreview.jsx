import VisualMediaStatus from './feedback/VisualMediaStatus';
import { useEffect, useRef, useState } from 'react';
import DotsLoading from './DotsLoading';
import { TextButton } from './ui/TextButton';
import { createImagePreviewLoad } from '../utils/ImagePreviewLoad';

/** 固定预览槽；换源重建会话。2026-11-02：可选全自动恢复和无按钮中性占位。 */
export default function AsyncImagePreview(props) {
  return <ImagePreviewSession key={[props.src, props.fallbackSrc].join('|')} {...props} />;
}

function ImagePreviewSession({ src, alt = '', style, imageStyle, imageClassName, fallbackSrc, decorative = false, onMouseDown, resolveSrc, recoverOnce = false, plain = false, visual = false, retryOnError = true, showRetry = retryOnError, showErrorLabel = true, automaticRecovery = false, continuousRecovery = false, timeoutMs, onLoadError }) {
  const [resolution, setResolution] = useState({ status: src ? 'loading' : 'error' });
  const loader = useRef(null);
  const recovered = useRef(false);
  const hasResolver = Boolean(resolveSrc);
  const resolver = useRef(resolveSrc);
  useEffect(() => { resolver.current = resolveSrc; }, [resolveSrc]);
  useEffect(() => {
    if (!src) return undefined;
    recovered.current = false;
    const session = createImagePreviewLoad({ src, fallbackSrc, resolveSrc: hasResolver ? (url, options) => resolver.current(url, options) : undefined, onChange: setResolution, automaticRecovery, continuousRecovery, timeoutMs });
    loader.current = session;
    queueMicrotask(session.start);
    return () => session.dispose();
  }, [src, fallbackSrc, hasResolver, automaticRecovery, continuousRecovery, timeoutMs]);
  const { status, resolvedSrc, message } = resolution;
  return (
    <div onMouseDown={onMouseDown} style={{
      position: 'relative', width: plain ? '100%' : 'calc(50% - 6px)',
      height: plain ? '100%' : '84px', borderRadius: plain ? 0 : '6px',
      border: plain ? 'none' : '1px solid var(--color-stroke-normal)',
      backgroundColor: plain ? 'transparent' : 'var(--color-stroke-normal)',
      overflow: 'hidden', flexShrink: 0, ...style,
    }}>
      {visual && !automaticRecovery && <VisualMediaStatus status={status} showRetry={showRetry} showErrorLabel={showErrorLabel} onRetry={src && !decorative ? () => loader.current?.retry() : undefined} />}
      {(!visual || automaticRecovery) && status === 'loading' && (
        <div aria-label="图片加载中" role="status" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <DotsLoading size={4} color="var(--color-brand-main)" gap={3} />
        </div>
      )}
      {!automaticRecovery && !visual && status === 'error' && (
        <div className="text-text-hint text-font-size-12" style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'center', justifyContent: 'center' }}>
          <span role="status">{message || '图片加载失败'}</span>
          {showRetry && src && !decorative && <TextButton size="small" variant="link" aria-label={alt ? '重试' + alt : '重试图片'} className="nodrag nopan" onPointerDown={event => event.stopPropagation()} onDoubleClick={event => event.stopPropagation()} onClick={event => { event.stopPropagation(); loader.current?.retry(); }}>重试</TextButton>}
        </div>
      )}
      {automaticRecovery && status === 'error' && (
        <div role="status" aria-label={src ? '资源加载异常，正在自动恢复' : '资源地址不可用'} style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'center', justifyContent: 'center', background: 'var(--color-surface-card)', color: 'var(--color-text-disabled)', fontSize: '11px', lineHeight: '16px', textAlign: 'center' }}>
          <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <rect x="3" y="6" width="26" height="20" rx="3" stroke="currentColor" strokeWidth="1.5" />
            <circle cx="11" cy="13" r="2.5" stroke="currentColor" strokeWidth="1.5" />
            <path d="M4 22L10 15L15 20L20 14L28 22" stroke="currentColor" strokeWidth="1.5" />
          </svg>
          <span>{src ? '资源加载异常，正在自动恢复' : '资源地址不可用'}</span>
        </div>
      )}
      {resolvedSrc && status !== 'error' && (
        <img className={imageClassName} draggable={false} key={resolution.attempt} src={resolvedSrc} alt={alt}
          onLoad={resolution.onLoad} onError={(event) => { resolution.onError(event); onLoadError?.(event); if (recoverOnce && !recovered.current) { recovered.current = true; queueMicrotask(() => loader.current?.retry()); } }}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', ...imageStyle, opacity: status === 'loaded' ? 1 : 0 }} />
      )}
    </div>
  );
}
