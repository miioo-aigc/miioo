import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { certificationLabel, certificationMessage, certificationUrl } from '../../utils/videoCertification.js';
import { createPortal } from 'react-dom';
import LoadingAnimation from '../LoadingAnimation';
import { useToastStore } from '../../stores/toastStore';
import { viewMediaEdit } from '../../stores/mediaEditNotice';
import { useCreationStore } from '../../stores/creationStore';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba PuHuiTi 2.0',system-ui,sans-serif";
const DOWNLOAD_ANIMATION_HEIGHT = 24;
const DOWNLOAD_ANIMATION_WIDTH = DOWNLOAD_ANIMATION_HEIGHT * (1118 / 405);

function ToastIcon({ type }) {
  if (type === 'success') {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style={{ overflow: 'visible', flexShrink: 0 }}>
        <path d="M8 14.667C9.841 14.667 11.508 13.921 12.714 12.714C13.921 11.508 14.667 9.841 14.667 8C14.667 6.159 13.921 4.492 12.714 3.286C11.508 2.08 9.841 1.333 8 1.333C6.159 1.333 4.492 2.08 3.286 3.286C2.08 4.492 1.333 6.159 1.333 8C1.333 9.841 2.08 11.508 3.286 12.714C4.492 13.921 6.159 14.667 8 14.667Z" fill="#52BF92" stroke="#52BF92" strokeWidth="1.333" strokeLinejoin="round" />
        <path d="M5.333 8L7.333 10L11.333 6" stroke="#FFFFFF" strokeWidth="1.333" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (type === 'warning') {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style={{ overflow: 'visible', flexShrink: 0 }}>
        <path d="M8 14.667C9.841 14.667 11.508 13.921 12.714 12.714C13.921 11.508 14.667 9.841 14.667 8C14.667 6.159 13.921 4.492 12.714 3.286C11.508 2.08 9.841 1.333 8 1.333C6.159 1.333 4.492 2.08 3.286 3.286C2.08 4.492 1.333 6.159 1.333 8C1.333 9.841 2.08 11.508 3.286 12.714C4.492 13.921 6.159 14.667 8 14.667Z" fill="#EB8B14" stroke="#EB8B14" strokeWidth="1.333" strokeLinejoin="round" />
        <path fillRule="evenodd" clipRule="evenodd" d="M8 12.333C8.46 12.333 8.833 11.96 8.833 11.5C8.833 11.04 8.46 10.667 8 10.667C7.54 10.667 7.167 11.04 7.167 11.5C7.167 11.96 7.54 12.333 8 12.333Z" fill="#FFFFFF" />
        <path d="M8 4V9.333" stroke="#FFFFFF" strokeWidth="1.333" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (type === 'error') {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style={{ overflow: 'visible', flexShrink: 0 }}>
        <path d="M8 14.667C9.841 14.667 11.508 13.921 12.714 12.714C13.921 11.508 14.667 9.841 14.667 8C14.667 6.159 13.921 4.492 12.714 3.286C11.508 2.08 9.841 1.333 8 1.333C6.159 1.333 4.492 2.08 3.286 3.286C2.08 4.492 1.333 6.159 1.333 8C1.333 9.841 2.08 11.508 3.286 12.714C4.492 13.921 6.159 14.667 8 14.667Z" fill="#F75F5F" stroke="#F75F5F" strokeWidth="1.333" strokeLinejoin="round" />
        <path d="M5.333 5.333L10.667 10.667M10.667 5.333L5.333 10.667" stroke="#FFFFFF" strokeWidth="1.333" strokeLinecap="round" />
      </svg>
    );
  }
  return null;
}

const [beforeLink, afterLink] = certificationMessage.split(certificationLabel);
export function CertificationText() {
  return <>{beforeLink}<a href={certificationUrl} target="_blank" rel="noopener noreferrer"
    className="cursor-pointer whitespace-nowrap hover:underline" style={{ color: '#60a5fa' }}>{certificationLabel}</a>{afterLink}</>;
}

function CertificationToast({ id }) {
  const remaining = useRef(10000);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const paused = hover || focus;
  useEffect(() => {
    if (paused) return;
    const start = performance.now();
    const timer = setTimeout(() => {
      const state = useToastStore.getState();
      if (state.toast?.id === id) state.hideToast();
    }, remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= performance.now() - start;
    };
  }, [id, paused]);
  return <div role="alert" className="pointer-events-auto flex items-center gap-[8px] px-[16px] py-[8px] rounded-medium bg-toast-bg backdrop-blur-[20px] text-text-primary text-font-size-16"
    style={{ width: 'max-content', maxWidth: 'min(720px,92vw)', fontFamily: FONT }}
    onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
    onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}>
    <ToastIcon type="error" />
    <span><CertificationText /></span>
    <button type="button" aria-label="关闭提示" title="关闭提示" className="shrink-0 cursor-pointer p-1" onClick={() => useToastStore.getState().hideToast()}><X size={16} /></button>
  </div>;
}

function MediaEditNotice({ item }) {
  const ownerId = useCreationStore(state => state.ownerId);
  const initialOwner = useRef(ownerId);
  const dismiss = useToastStore(state => state.dismissEditNotice);
  const [seconds, setSeconds] = useState(10);
  useEffect(() => {
    if (ownerId !== initialOwner.current) { dismiss(item.id); return; }
    const tick = () => setSeconds(Math.max(1, Math.ceil((item.expiresAt - Date.now()) / 1000)));
    const interval = setInterval(tick, 1000);
    const timeout = setTimeout(() => dismiss(item.id), Math.max(0, item.expiresAt - Date.now()));
    return () => { clearInterval(interval); clearTimeout(timeout); };
  }, [dismiss, item.id, item.expiresAt, ownerId]);
  return <div className="pointer-events-auto flex items-center gap-[8px] px-[16px] py-[8px] rounded-medium bg-toast-bg backdrop-blur-[20px] text-text-primary text-font-size-16" style={{ fontFamily: FONT }}>
    <span role="status">本次结果可以在创作会话中<button type="button" className="cursor-pointer underline underline-offset-3" style={{ color: 'var(--color-text-accent)' }}
      onClick={() => { dismiss(item.id); viewMediaEdit(item, ownerId); }}>查看</button>。</span>
    <span aria-hidden="true" className="whitespace-nowrap tabular-nums text-white-60">{seconds}秒</span>
    <button type="button" aria-label="关闭提醒" className="cursor-pointer p-1" onClick={() => dismiss(item.id)}><X size={16} /></button>
  </div>;
}

export default function GlobalToast() {
  const editNotices = useToastStore(state => state.editNotices);
  const toast = useToastStore((state) => state.toast);
  const downloadToasts = useToastStore((state) => state.downloadToasts);
  const visibleToasts = [
    ...downloadToasts.map((item) => ({ ...item, kind: 'download' })),
    ...(toast ? [{ ...toast, kind: 'status' }] : []),
  ];
  if (!visibleToasts.length && !editNotices.length) return null;

  return createPortal(
    <div style={{ position: 'fixed', top: '80px', left: '50%', transform: 'translateX(-50%)', zIndex: 99999, maxWidth: '92vw', pointerEvents: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
      {editNotices.map(item => <MediaEditNotice key={item.id} item={item} />)}
      {visibleToasts.map((item) => {
        if (item.certification) return <CertificationToast key={item.id} id={item.id} />;
        const message = item.kind === 'download' && item.progress !== null
          ? `${item.message} ${item.progress}%`
          : item.message;
        const renderText = (text) => item.mutedText ? text.split(item.mutedText).map((part, index) => <span key={index}>
          {index > 0 && <span style={{ color: 'var(--color-white-60)' }}>{item.mutedText}</span>}{part}
        </span>) : text;
        const action = item.action && <a href={item.action.href}
          role={item.action.href ? undefined : 'button'}
          tabIndex={0}
          style={{ pointerEvents: 'auto', cursor: 'pointer', color: 'var(--color-text-accent)', textDecoration: 'underline', textUnderlineOffset: '3px' }}
          onKeyDown={(event) => {
            if (!item.action.href && (event.key === 'Enter' || event.key === ' ')) {
              event.preventDefault();
              event.currentTarget.click();
            }
          }}
          onClick={(event) => {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            item.action.onClick?.();
            useToastStore.getState().hideToast();
          }}>{item.action.label}</a>;
        const inlineIndex = item.action?.inline && item.action.label
          ? message.indexOf(item.action.label) : -1;
        const messageContent = inlineIndex >= 0
          ? <>{renderText(message.slice(0, inlineIndex))}{action}{renderText(message.slice(inlineIndex + item.action.label.length))}</>
          : <>{renderText(message)}{action}</>;

        return (
          <div key={item.id} className="flex items-center gap-[8px] px-[16px] py-[8px] rounded-medium bg-toast-bg backdrop-blur-[20px]" style={{ maxWidth: message.includes('\n') ? 'min(720px, 92vw)' : 'min(600px, 92vw)', alignItems: message.includes('\n') ? 'flex-start' : 'center', whiteSpace: 'pre-line', overflowWrap: 'anywhere', animation: 'slideUpBounce 250ms cubic-bezier(0.34, 1.56, 0.64, 1) forwards' }}>
            {item.kind === 'download'
              ? <LoadingAnimation width={DOWNLOAD_ANIMATION_WIDTH} style={{ height: `${DOWNLOAD_ANIMATION_HEIGHT}px` }} />
              : <ToastIcon type={item.type} />}
            <span className="text-text-primary text-font-size-16 font-font-weight-regular" style={{ fontFamily: FONT }}>{messageContent}</span>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}
