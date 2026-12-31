/**
 * @file ScriptMessageArea.jsx
 * @structure-index
 *
 * ─── 组件职责 ───────────────────────────────────────────────────────
 *   展示持久化剧本对话消息，支持流式消息滚动到最新内容
 *
 * ─── 数据边界 ───────────────────────────────────────────────────────
 *   只接收归一化消息和当前流式状态，不调用接口、不持有页面请求状态
 *
 * ─── 局部展示组件 ─────────────────────────────────────────────────── L33–L116
 *   AssistantMessageContent 解析 AI 对话消息的 Markdown，并保留剧本换行
 *   MessageBubble            区分用户与 AI 消息的气泡展示和加载、失败状态
 *
 * ─── 组件入口 ─────────────────────────────────────────────────────── L118–292
 *   ScriptMessageArea        管理消息滚动跟随及长内容悬浮滚动条
 *
 * ─── 更新记录 ────────────────────────────────────────────────────────
 *   2026-07-27  将用户消息气泡的三个圆角固定为 16px，保留右下角直角
 *   2026-07-27  流式输出期间允许用户上滑查看上下文，离开底部后暂停自动滚动
 *   2026-08-10  手动暂停视为正常状态，保留已输出正文的正常颜色
 *   2026-08-11  对话上下文超过两页时，在屏幕右侧 8px 处显示滚动时可见的悬浮滚动条
 *   2026-12-01  悬浮滚动条支持热区唤起、轨道点击与滑块拖拽，鼠标停留期间保持可见
 *   2026-08-17  AI 对话消息改为安全渲染 Markdown，避免格式标记直接展示
 *   2026-09-18  剧本解构成功后，对话底部提供回到剧本编排与确认进入的双入口
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { TextButton } from '../ui';
import ScriptMessageLoading from './ScriptMessageLoading';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";
const FONT_SEMIBOLD = "'AlibabaPuHuiTi_2_75_SemiBold','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";

function ScriptOutlineIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 81.92 81.92" width="16" height="16" style={{ flexShrink: 0 }}>
      <path d="M63.706 48.827H39.506c-.672-.071-1.34.165-1.817.642a2.237 2.237 0 0 0-.643 1.818c-.012.656.243 1.289.708 1.753a2.418 2.418 0 0 0 1.752.707h24.2c.672.071 1.34-.165 1.817-.643a2.237 2.237 0 0 0 .643-1.817c.012-.656-.243-1.29-.708-1.753-.463-.465-1.097-.72-1.752-.707z m0-21.024H39.506c-.672-.071-1.34.165-1.817.642a2.237 2.237 0 0 0-.643 1.818c-.071.672.165 1.34.643 1.817a2.237 2.237 0 0 0 1.817.643h24.2c.672.071 1.34-.165 1.817-.643a2.237 2.237 0 0 0 .643-1.817c.012-.656-.243-1.289-.708-1.753a2.415 2.415 0 0 0-1.752-.707z m0 0" fill="currentColor" />
      <path d="M65.808 6.376H15.978c-6.01.025-10.87 4.904-10.87 10.915v47.325c.025 5.993 4.877 10.846 10.87 10.87h49.83c5.993-.025 10.845-4.877 10.87-10.87V17.291c.062-2.906-1.062-5.71-3.114-7.769-2.05-2.059-4.85-3.194-7.756-3.146z m5.592 58.599a5.548 5.548 0 0 1-1.625 3.967 5.55 5.55 0 0 1-3.967 1.625H15.978a5.549 5.549 0 0 1-3.968-1.625 5.547 5.547 0 0 1-1.624-3.967V17.291a5.549 5.549 0 0 1 1.608-3.996 5.546 5.546 0 0 1 3.983-1.64h49.83a5.548 5.548 0 0 1 5.592 5.592v47.728z m0 0" fill="currentColor" />
      <path d="M25.103 43.592c-4.459 0-8.074 3.615-8.073 8.075s3.614 8.074 8.073 8.073 8.074-3.614 8.075-8.073-3.616-8.074-8.075-8.075z m0 10.512c-.766.07-1.525-.205-2.069-.748a2.595 2.595 0 0 1-.748-2.069 2.594 2.594 0 0 1 .748-2.069c.544-.544 1.302-.818 2.069-.75.766-.07 1.525.205 2.069.75.544.544.818 1.302.75 2.069.012.751-.281 1.475-.812 2.005a2.771 2.771 0 0 1-2.007.812zM31.41 23.598l-7.694 7.694-3.489-3.489a2.326 2.326 0 0 0-1.744-.788c-.668 0-1.303.287-1.745.788a2.326 2.326 0 0 0-.788 1.745c0 .667.287 1.303.788 1.744l5.547 5.636a2.953 2.953 0 0 0 2.102.716c1.074 0 1.074-.358 2.103-.716l9.483-9.393a2.325 2.325 0 0 0 .787-1.745c0-.667-.286-1.303-.787-1.745-2.102-.984-3.49-.984-4.563-.447z m0 0" fill="currentColor" />
    </svg>
  );
}

function MiiooMark() {
  return (
    <svg aria-hidden="true" width="28" height="28" viewBox="0 0 28 28" xmlns="http://www.w3.org/2000/svg" style={{ width: '28px', height: '28px', flexShrink: 0, borderRadius: '50%' }}>
      <rect width="28" height="28" rx="14" fill="#FEFC8E" />
      <rect x="0.5" y="0.5" width="27" height="27" rx="13.5" fill="none" stroke="#FFFFFF80" />
      <path d="M16.028 20.344C16.028 21.48 15.12 22.4 14 22.4C12.88 22.4 11.973 21.48 11.973 20.344C11.973 19.209 12.88 18.288 14 18.288C15.12 18.288 16.028 19.209 16.028 20.344Z" fill="#00D4FF" />
      <path d="M5.6 5.6C5.6 5.6 5.6 5.6 5.6 5.6C5.612 7.379 6.161 9.028 7.092 10.389C7.96 11.658 8.728 13.064 8.728 14.601V20.836C8.728 21.7 8.028 22.4 7.164 22.4C6.3 22.4 5.6 21.7 5.6 20.836V5.6C5.6 5.6 5.6 5.6 5.6 5.6Z" fill="#191919" />
      <path d="M22.4 20.836C22.4 21.7 21.699 22.4 20.836 22.4C19.972 22.4 19.271 21.7 19.271 20.836V14.601C19.271 13.064 20.04 11.658 20.907 10.389C21.838 9.028 22.387 7.379 22.399 5.6C22.399 5.6 22.399 5.6 22.399 5.6C22.4 5.6 22.4 5.6 22.4 5.6V20.836Z" fill="#191919" />
      <path d="M21.818 8.66C21.937 8.354 22.399 8.385 22.399 8.713C22.399 13.418 18.639 17.231 13.999 17.231C9.36 17.231 5.6 13.418 5.6 8.713C5.6 8.385 6.062 8.354 6.18 8.66C7.408 11.821 10.446 14.059 13.999 14.059C17.553 14.059 20.591 11.821 21.818 8.66Z" fill="#191919" />
    </svg>
  );
}

function AssistantMessageContent({ content }) {
  return (
    <ReactMarkdown
      components={{
        h1: ({ children, ...props }) => <h1 {...props} style={{ margin: '0px 0px 8px', color: '#FFFFFF', fontFamily: FONT_SEMIBOLD, fontSize: '16px', lineHeight: '22px', fontWeight: 600 }}>{children}</h1>,
        h2: ({ children, ...props }) => <h2 {...props} style={{ margin: '8px 0px 4px', color: '#FFFFFF', fontFamily: FONT_SEMIBOLD, fontSize: '15px', lineHeight: '21px', fontWeight: 600 }}>{children}</h2>,
        h3: ({ children, ...props }) => <h3 {...props} style={{ margin: '8px 0px 4px', color: '#FFFFFF', fontFamily: FONT_SEMIBOLD, fontSize: '14px', lineHeight: '20px', fontWeight: 600 }}>{children}</h3>,
        p: ({ children, ...props }) => <p {...props} style={{ margin: '0px 0px 4px', whiteSpace: 'pre-wrap' }}>{children}</p>,
        strong: ({ children, ...props }) => <strong {...props} style={{ color: '#FFFFFF', fontFamily: FONT_SEMIBOLD, fontWeight: 600 }}>{children}</strong>,
        ul: ({ children, ...props }) => <ul {...props} style={{ margin: '0px 0px 4px', paddingLeft: '20px', whiteSpace: 'pre-wrap' }}>{children}</ul>,
        ol: ({ children, ...props }) => <ol {...props} style={{ margin: '0px 0px 4px', paddingLeft: '20px', whiteSpace: 'pre-wrap' }}>{children}</ol>,
        li: ({ children, ...props }) => <li {...props} style={{ margin: '2px 0px' }}>{children}</li>,
        blockquote: ({ children, ...props }) => <blockquote {...props} style={{ margin: '4px 0px', paddingLeft: '8px', borderLeft: '2px solid #FFFFFF33', color: '#FFFFFFB3', whiteSpace: 'pre-wrap' }}>{children}</blockquote>,
        code: ({ children, ...props }) => <code {...props} style={{ padding: '1px 4px', borderRadius: '4px', background: '#FFFFFF14', fontFamily: 'monospace', fontSize: '13px' }}>{children}</code>,
      }}
    >
      {content}
    </ReactMarkdown>
  );
}

function MessageBubble({ message, isActive }) {
  const isUser = message.role === 'user';
  const isError = message.status === 'failed';
  const showLoading = isActive && message.role === 'assistant' && message.status === 'streaming' && !message.content;

  if (!isUser) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', width: '100%', gap: '6px', overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', height: '34px', flexShrink: 0 }}>
          <MiiooMark />
          <span style={{ color: '#FFFFFFB3', fontFamily: FONT_SEMIBOLD, fontSize: '14px', lineHeight: '18px', fontWeight: 600 }}>Miioo</span>
        </div>
        <div style={{ alignSelf: 'stretch', paddingLeft: '32px', color: isError ? '#F75F5F' : '#FFFFFF', fontFamily: FONT, fontSize: '14px', lineHeight: '20px', overflowWrap: 'anywhere' }}>
          {showLoading ? <ScriptMessageLoading /> : (message.content ? <AssistantMessageContent content={message.content} /> : (isError ? modelFailureMessage(message.errorMessage, '本次创作未完成', message.errorCode) : ''))}
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', width: '100%' }}>
      <div
        style={{
          maxWidth: '100%',
          padding: '8px 12px',
          borderRadius: '16px 16px 0px 16px',
          background: '#343435',
          color: isError ? '#F75F5F' : '#FFFFFF',
          fontFamily: FONT,
          fontSize: '14px',
          lineHeight: '18px',
          whiteSpace: 'pre-wrap',
          overflowWrap: 'anywhere',
        }}
      >
        {message.content || (isError ? modelFailureMessage(message.errorMessage, '本次创作未完成', message.errorCode) : '')}
      </div>
    </div>
  );
}

export default function ScriptMessageArea({ messages = [], activeMessageId = null, hasScript = false, onOpenScript, hasBackToOutline = false, onBackToOutline }) {
  const scrollRef = useRef(null);
  const contentRef = useRef(null);
  const shouldFollowLatestRef = useRef(true);
  const scrollbarTimerRef = useRef(null);
  const scrollbarHoveredRef = useRef(false);
  const scrollbarDraggingRef = useRef(false);
  const scrollbarTrackRef = useRef(null);
  const dragCleanupRef = useRef(null);
  const [scrollbarState, setScrollbarState] = useState({
    isScrolling: false,
    isDragging: false,
    overflows: false,
    top: 0,
    height: 0,
    thumbTop: 0,
    thumbHeight: 0,
  });

  const updateScrollbarMetrics = useCallback((container, options = {}) => {
    if (!container) return;
    const { scrollTop, scrollHeight, clientHeight } = container;
    const rect = container.getBoundingClientRect();
    const overflows = scrollHeight > clientHeight + 1;
    const trackHeight = rect.height;
    const scrollableDistance = Math.max(scrollHeight - clientHeight, 1);
    const thumbHeight = Math.max(20, (clientHeight / scrollHeight) * trackHeight);
    const thumbTop = (scrollTop / scrollableDistance) * Math.max(trackHeight - thumbHeight, 0);

    setScrollbarState((prev) => {
      const nextIsScrolling = options.scrolling ?? prev.isScrolling;
      if (
        prev.isScrolling === nextIsScrolling
        && prev.overflows === overflows
        && prev.top === rect.top
        && prev.height === trackHeight
        && Math.abs(prev.thumbTop - thumbTop) < 0.5
        && Math.abs(prev.thumbHeight - thumbHeight) < 0.5
      ) {
        return prev;
      }
      return {
        isScrolling: nextIsScrolling,
        isDragging: prev.isDragging,
        overflows,
        top: rect.top,
        height: trackHeight,
        thumbTop,
        thumbHeight,
      };
    });
  }, []);

  useEffect(() => {
    const container = scrollRef.current;
    if (container && shouldFollowLatestRef.current) container.scrollTop = container.scrollHeight;
    if (container) updateScrollbarMetrics(container);
  }, [messages, activeMessageId, updateScrollbarMetrics]);

  useEffect(() => {
    const container = scrollRef.current;
    const content = contentRef.current;
    if (!container) return;

    updateScrollbarMetrics(container);
    const handleWindowResize = () => updateScrollbarMetrics(container);
    window.addEventListener('resize', handleWindowResize);
    const observer = new ResizeObserver(() => updateScrollbarMetrics(container));
    observer.observe(container);
    if (content) observer.observe(content);

    return () => {
      window.removeEventListener('resize', handleWindowResize);
      observer.disconnect();
      clearTimeout(scrollbarTimerRef.current);
      dragCleanupRef.current?.();
    };
  }, [updateScrollbarMetrics]);

  const handleScroll = (event) => {
    const container = event.currentTarget;
    const distanceToBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    shouldFollowLatestRef.current = distanceToBottom <= 24;
    updateScrollbarMetrics(container, { scrolling: true });
    clearTimeout(scrollbarTimerRef.current);
    scrollbarTimerRef.current = setTimeout(() => {
      if (scrollbarHoveredRef.current || scrollbarDraggingRef.current) return;
      updateScrollbarMetrics(container, { scrolling: false });
    }, 500);
  };

  const showScrollbar = () => {
    scrollbarHoveredRef.current = true;
    clearTimeout(scrollbarTimerRef.current);
    updateScrollbarMetrics(scrollRef.current, { scrolling: true });
  };

  const hideScrollbar = () => {
    scrollbarHoveredRef.current = false;
    if (!scrollbarDraggingRef.current) updateScrollbarMetrics(scrollRef.current, { scrolling: false });
  };

  const scrollFromPointer = useCallback((clientY, dragOffset) => {
    const container = scrollRef.current;
    const track = scrollbarTrackRef.current;
    if (!container || !track) return;
    const trackRect = track.getBoundingClientRect();
    const maxThumbTop = Math.max(trackRect.height - scrollbarState.thumbHeight, 0);
    const nextThumbTop = Math.min(Math.max(clientY - trackRect.top - dragOffset, 0), maxThumbTop);
    const ratio = maxThumbTop > 0 ? nextThumbTop / maxThumbTop : 0;
    container.scrollTop = ratio * Math.max(container.scrollHeight - container.clientHeight, 0);
  }, [scrollbarState.thumbHeight]);

  const handleScrollbarPointerDown = (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const track = scrollbarTrackRef.current;
    if (!track) return;
    const trackRect = track.getBoundingClientRect();
    const clickedThumb = event.target.dataset.scrollbarThumb === 'true';
    const dragOffset = clickedThumb
      ? event.clientY - trackRect.top - scrollbarState.thumbTop
      : scrollbarState.thumbHeight / 2;

    scrollbarDraggingRef.current = true;
    clearTimeout(scrollbarTimerRef.current);
    setScrollbarState((prev) => ({ ...prev, isDragging: true, isScrolling: true }));
    if (!clickedThumb) scrollFromPointer(event.clientY, dragOffset);

    const handlePointerMove = (moveEvent) => {
      moveEvent.preventDefault();
      scrollFromPointer(moveEvent.clientY, dragOffset);
    };
    const finishDragging = () => {
      scrollbarDraggingRef.current = false;
      setScrollbarState((prev) => ({
        ...prev,
        isDragging: false,
        isScrolling: scrollbarHoveredRef.current,
      }));
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishDragging);
      window.removeEventListener('pointercancel', finishDragging);
      dragCleanupRef.current = null;
    };
    dragCleanupRef.current?.();
    dragCleanupRef.current = finishDragging;
    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', finishDragging);
    window.addEventListener('pointercancel', finishDragging);
  };

  return (
    <>
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        style={{
          width: 'min(800px, 100%)',
          maxWidth: '100%',
          alignSelf: 'center',
          minHeight: 0,
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          padding: '0px 24px 16px',
          boxSizing: 'border-box',
          scrollbarGutter: 'stable',
        }}
      >
        <div ref={contentRef} style={{ display: 'flex', flexDirection: 'column', gap: '22px', width: '100%' }}>
          {messages.map((message) => (
            <MessageBubble key={message.id} message={message} isActive={message.id === activeMessageId} />
          ))}
          {hasScript && onOpenScript && hasBackToOutline && onBackToOutline && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '0 32px' }}>
              <TextButton
                type="button"
                variant="link"
                onClick={onBackToOutline}
                className="rounded-[6px] text-[14px] focus-visible:outline focus-visible:outline-[1px] focus-visible:outline-[#2DC3E180]"
                contentClassName="text-[14px] leading-[20px]"
                style={{ fontFamily: FONT, lineHeight: '20px' }}
              >
                回到剧本编排
              </TextButton>
              <TextButton
                type="button"
                variant="link"
                icon={<ScriptOutlineIcon />}
                onClick={onOpenScript}
                className="rounded-[6px] text-[14px] focus-visible:outline focus-visible:outline-[1px] focus-visible:outline-[#2DC3E180]"
                contentClassName="text-[14px] leading-[20px]"
                style={{ fontFamily: FONT, lineHeight: '20px' }}
              >
                确认内容，重新编排剧本
              </TextButton>
            </div>
          )}
          {hasScript && onOpenScript && !(hasBackToOutline && onBackToOutline) && (
            <TextButton
              type="button"
              variant="link"
              icon={<ScriptOutlineIcon />}
              onClick={onOpenScript}
              className="rounded-[6px] text-[14px] focus-visible:outline focus-visible:outline-[1px] focus-visible:outline-[#2DC3E180]"
              contentClassName="text-[14px] leading-[20px]"
              style={{ alignSelf: 'flex-start', marginLeft: '32px', fontFamily: FONT, lineHeight: '20px' }}
            >
              确认初稿，进入剧本编排
            </TextButton>
          )}
        </div>
      </div>
      {scrollbarState.overflows && (
        <div
          ref={scrollbarTrackRef}
          aria-label="对话内容滚动条"
          role="scrollbar"
          aria-orientation="vertical"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round((scrollbarState.thumbTop / Math.max(scrollbarState.height - scrollbarState.thumbHeight, 1)) * 100)}
          onPointerEnter={showScrollbar}
          onPointerLeave={hideScrollbar}
          onPointerDown={handleScrollbarPointerDown}
          style={{
            position: 'fixed',
            top: scrollbarState.top,
            right: 0,
            width: '28px',
            height: scrollbarState.height,
            opacity: scrollbarState.isScrolling || scrollbarState.isDragging ? 1 : 0,
            cursor: 'pointer',
            transition: 'opacity 120ms ease',
            zIndex: 20,
          }}
        >
          <div
            data-scrollbar-thumb="true"
            style={{
              position: 'absolute',
              top: scrollbarState.thumbTop,
              left: '8px',
              width: '12px',
              height: scrollbarState.thumbHeight,
              borderRadius: '9999px',
              background: 'rgba(255,255,255,0.08)',
              cursor: scrollbarState.isDragging ? 'grabbing' : 'grab',
            }}
          />
        </div>
      )}
    </>
  );
}
import { modelFailureMessage } from '../../utils/ProviderModelMessages.js';

