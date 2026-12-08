import { useEffect, useId, useRef, useState } from 'react';
import HomeTrialContent from './HomeTrialContent';
import './HomeTrialButton.css';

/** 两个顶栏共用循环展示与扫码浮窗；悬停、键盘聚焦和点击保留暂停循环。 */
export default function HomeTrialButton({ onDismissReminder, dismissing = false, dismissError = '' }) {
  const [phase, setPhase] = useState('opening');
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const panelId = useId();
  const held = hovered || focused || pinned;
  const open = !dismissed && held;

  useEffect(() => {
    if (held) return;
    const transitions = {
      opening: [600, 'expanded'],
      expanded: [3000, 'closing'],
      closing: [300, 'hidden'],
      hidden: [300, 'opening'],
    };
    const [delay, next] = transitions[phase];
    const timer = window.setTimeout(() => setPhase(next), delay);
    return () => window.clearTimeout(timer);
  }, [phase, held]);

  useEffect(() => {
    if (!pinned || hovered || focused) return;
    const timer = window.setTimeout(() => {
      setPinned(false);
      setDismissed(true);
      setPhase('closing');
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [pinned, hovered, focused]);

  useEffect(() => {
    if (!open) return;
    const dismiss = () => { setPinned(false); setDismissed(true); };
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) dismiss();
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        dismiss();
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const enter = () => {
    setHovered(true);
    setDismissed(false);
    setPhase('expanded');
  };
  return (
    <div className="home-trial" ref={rootRef} data-phase={held ? 'expanded' : phase} data-idle={!held}
      onMouseEnter={enter} onMouseLeave={() => setHovered(false)}
      onFocus={(event) => {
        if (event.target.matches(':focus-visible')) {
          setFocused(true); setDismissed(false); setPhase('expanded');
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}>
      <button className="home-trial__button" type="button" ref={buttonRef}
        aria-expanded={open} aria-controls={panelId} aria-haspopup="dialog"
        tabIndex={phase === 'hidden' && !held ? -1 : 0}
        onClick={() => { setPinned(true); setDismissed(false); setPhase('expanded'); }}>
        <span>免费试用</span>
        <span className="home-trial__badge-slot"><span className="home-trial__badge">新用户专享</span></span>
      </button>
      {open && <div id={panelId} className="home-trial__panel" role="dialog" aria-label="新用户免费试用">
        <HomeTrialContent onDismissReminder={onDismissReminder} dismissing={dismissing} dismissError={dismissError} />
      </div>}
    </div>
  );
}
