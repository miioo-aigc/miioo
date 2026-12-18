import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { normalizeImageUrl } from '../../utils/imageUrl';
import AsyncImagePreview from '../AsyncImagePreview';
import { Button } from '../ui';

/** Read-only submitted references; never reads the current composer's files. */
export default function CreationConversationReferences({ turn, resolveReferences }) {
  const [resolved, setResolved] = useState(null);
  const [error, setError] = useState('');
  const refreshing = useRef(false);
  const refresh = async () => {
    if (refreshing.current) return;
    refreshing.current = true;
    setError('');
    try {
      const references = await resolveReferences({ turnId: turn.id, sessionId: turn.sessionId, references: turn.input.references });
      setResolved({ input: turn.input, references });
    } catch (failure) { setError(failure.message); }
    finally { refreshing.current = false; }
  };
  const renewed = resolved?.input === turn.input;
  const expired = () => {
    if (renewed || error) setError('参考素材预览已失效');
    else void refresh();
  };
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
    if (file.mediaType === 'audio' || !file.url) return;
    timerRef.current = setTimeout(() => setPreview({ file, ...positionRef.current }), 300);
  };
  const data = renewed ? resolved.references : turn.input;
  const refs = data.referenceFiles;
  const labels = { image: '图片', video: '视频', audio: '音频' };
  const roles = { first_frame: '首帧', last_frame: '尾帧' };
  if (!refs.length) return null;
  return <>
    {error && <div role="status" className="pt-[12px] text-font-size-12 text-text-alert">{error}
      <Button variant="link" onClick={refresh}>重试</Button>
    </div>}
    <div aria-label="本轮参考素材" className="flex min-w-0 gap-[8px] overflow-x-auto pt-[12px]">
      {refs.map((file, index) => <div key={index} aria-label={roles[file.role] || (labels[file.mediaType] || '参考素材') + (index + 1)}
        onMouseEnter={(event) => enter(event, file)} onMouseLeave={dismiss}
        onMouseMove={(event) => { positionRef.current = { x: event.clientX, y: event.clientY }; }}
        className="relative h-[48px] w-[48px] shrink-0 cursor-default overflow-hidden rounded-[8px] bg-white/5 text-font-size-12 text-white/80">
        {file.mediaType === 'image' && !file.previewUrl ? <Button variant="link" onClick={refresh}>重试</Button>
          : file.mediaType === 'image' || file.posterUrl ? <AsyncImagePreview plain showRetry={false} onLoadError={expired} src={file.mediaType === 'image' ? file.previewUrl : file.posterUrl} alt="" imageStyle={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-[20px]">{file.mediaType === 'audio' ? '♫' : '▶'}</span>}
        {file.mediaType === 'video' && <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center bg-black/20 text-white">▶</span>}
      </div>)}
    </div>
    {preview && createPortal(<div className="pointer-events-none fixed z-[9998] overflow-hidden rounded-[10px] bg-[#161616] shadow-xl"
      style={{ left: Math.max(8, Math.min(preview.x + 12, window.innerWidth - Math.min(360, window.innerWidth - 16) - 8)), top: Math.max(8, preview.y - 12), transform: preview.y > 100 ? 'translateY(-100%)' : undefined, maxWidth: 'min(360px, calc(100vw - 16px))', maxHeight: Math.max(48, Math.min(360, preview.y > 100 ? preview.y - 20 : window.innerHeight - preview.y - 20)) }}>
      {preview.file.mediaType === 'video' ? <video onError={expired} src={normalizeImageUrl(preview.file.url)} autoPlay muted loop playsInline controls={false} style={{ display: 'block', maxWidth: 'min(360px, calc(100vw - 16px))', maxHeight: Math.max(48, Math.min(360, preview.y > 100 ? preview.y - 20 : window.innerHeight - preview.y - 20)), objectFit: 'contain' }} />
        : <img onError={expired} src={normalizeImageUrl(preview.file.url)} alt="" style={{ display: 'block', maxWidth: 'min(360px, calc(100vw - 16px))', maxHeight: Math.max(48, Math.min(360, preview.y > 100 ? preview.y - 20 : window.innerHeight - preview.y - 20)), objectFit: 'contain' }} />}
    </div>, document.body)}
  </>;
}
