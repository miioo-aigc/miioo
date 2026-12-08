import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { normalizeImageUrl } from '../../utils/imageUrl';
import AsyncImagePreview from '../AsyncImagePreview';
import { hasSubmittedReferences } from './CreationReferenceAvailability';

/** Read-only submitted references; never reads the current composer's files. */
export default function CreationConversationReferences({ turn, resolveReferences }) {
  const [resolved, setResolved] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const resolveRef = useRef(resolveReferences);
  useEffect(() => { resolveRef.current = resolveReferences; }, [resolveReferences]);
  const submittedData = { ...turn, ...(turn.generation || {}), ...(turn.input || {}) };
  const hasReferences = hasSubmittedReferences(submittedData);
  useEffect(() => {
    if (!resolveRef.current || !hasReferences) return;
    let active = true;
    resolveRef.current({ id: turn.id, sessionId: turn.sessionId }).then(value => { if (active) { setResolved(value); setError(''); } })
      .catch(failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [turn.id, turn.sessionId, turn.revision, attempt, hasReferences]);
  const [preview, setPreview] = useState(null);
  const timerRef = useRef(null);
  const positionRef = useRef({ x: 0, y: 0 });
  const dismiss = () => { clearTimeout(timerRef.current); setPreview(null); };
  useEffect(() => {
    const close = () => { clearTimeout(timerRef.current); setPreview(null); };
    window.addEventListener('scroll', close, true);
    window.addEventListener('blur', close);
    return () => {
      clearTimeout(timerRef.current);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('blur', close);
    };
  }, []);
  const enter = (event, file) => {
    dismiss();
    positionRef.current = { x: event.clientX, y: event.clientY };
    if (file.asset_type === 'audio' || !file.url) return;
    timerRef.current = setTimeout(() => setPreview({ file, ...positionRef.current }), 300);
  };
  const data = resolveReferences ? resolved || {} : submittedData;
  const refs = [];
  const append = (items, type, label) => (items || []).forEach((item, index) => {
    const file = typeof item === 'string' ? { url: item } : item;
    if (!file) return;
    refs.push({ ...file, asset_type: type, name: file.name || label + (index + 1),
      label: label + (index + 1), url: file.url || file.sourceUrl || file.originalUrl || file.previewUrl,
      preview_url: type === 'image' ? file.previewUrl || file.url || file.originalUrl : undefined,
      posterUrl: file.posterUrl || file.thumbnailUrl });
  });
  append(data.refImages, 'image', '图片');
  append(data.refVideos, 'video', '视频');
  append(data.refAudios, 'audio', '音频');
  for (const [key, label] of [['firstFrameUrl', '首帧'], ['lastFrameUrl', '尾帧']]) {
    const file = data[key === 'firstFrameUrl' ? 'firstFrameFile' : 'lastFrameFile'];
    if (file || data[key]) refs.push({ ...file, asset_type: 'image', url: file?.url || data[key], name: label, label });
  }
  if (resolveReferences && hasReferences && (!resolved || error)) return <div role="status" className="pt-[12px] text-font-size-12 text-text-alert">
    {error || '正在解析本轮参考素材…'}{error && <button type="button" onClick={() => setAttempt(value => value + 1)}>重试</button>}
  </div>;
  if (!refs.length) return null;
  return <>
    <div aria-label="本轮参考素材" className="flex min-w-0 gap-[8px] overflow-x-auto pt-[12px]">
      {refs.map((file, index) => <div key={index} aria-label={file.label}
        onMouseEnter={(event) => enter(event, file)} onMouseLeave={dismiss}
        onMouseMove={(event) => { positionRef.current = { x: event.clientX, y: event.clientY }; }}
        className="relative h-[48px] w-[48px] shrink-0 cursor-default overflow-hidden rounded-[8px] bg-white/5 text-font-size-12 text-white/80">
        {file.asset_type === 'image' || file.posterUrl ? <AsyncImagePreview plain src={file.asset_type === 'image' ? file.preview_url || file.url : file.posterUrl} alt="" imageStyle={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-[20px]">{file.asset_type === 'audio' ? '♫' : '▶'}</span>}
        {file.asset_type === 'video' && <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center bg-black/20 text-white">▶</span>}
      </div>)}
    </div>
    {preview && createPortal(<div className="pointer-events-none fixed z-[9998] overflow-hidden rounded-[10px] bg-[#161616] shadow-xl"
      style={{ left: Math.max(8, Math.min(preview.x + 12, window.innerWidth - Math.min(360, window.innerWidth - 16) - 8)), top: Math.max(8, preview.y - 12), transform: preview.y > 100 ? 'translateY(-100%)' : undefined, maxWidth: 'min(360px, calc(100vw - 16px))', maxHeight: Math.max(48, Math.min(360, preview.y > 100 ? preview.y - 20 : window.innerHeight - preview.y - 20)) }}>
      {preview.file.asset_type === 'video' ? <video src={normalizeImageUrl(preview.file.url)} autoPlay muted loop playsInline controls={false} style={{ display: 'block', maxWidth: 'min(360px, calc(100vw - 16px))', maxHeight: Math.max(48, Math.min(360, preview.y > 100 ? preview.y - 20 : window.innerHeight - preview.y - 20)), objectFit: 'contain' }} />
        : <img src={normalizeImageUrl(preview.file.url)} alt="" style={{ display: 'block', maxWidth: 'min(360px, calc(100vw - 16px))', maxHeight: Math.max(48, Math.min(360, preview.y > 100 ? preview.y - 20 : window.innerHeight - preview.y - 20)), objectFit: 'contain' }} />}
    </div>, document.body)}
  </>;
}
