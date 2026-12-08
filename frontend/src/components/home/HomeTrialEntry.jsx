import { useEffect, useRef, useState } from 'react';
import { apiGetTrialEligibility, apiDismissTrialReminder } from '../../api/trial';
import { getAuthSessionGeneration } from '../../api/request';
import HomeTrialButton from './HomeTrialButton';

const GUEST_DISMISS_KEY = 'miioo:trial-reminder:guest-dismissed';
function readGuestDismissed() {
  try { return localStorage.getItem(GUEST_DISMISS_KEY) === 'true'; } catch { return false; }
}

/** 业务入口负责后台资格，按钮仅在当前登录会话明确获准时挂载。 */
export default function HomeTrialEntry({ isLoggedIn, ownerId }) {
  const [result, setResult] = useState(null);
  const [guestDismissed, setGuestDismissed] = useState(readGuestDismissed);
  const [dismissing, setDismissing] = useState(false);
  const [dismissError, setDismissError] = useState('');
  const dismissal = useRef({ pending: false, done: false });
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    const sync = () => setGuestDismissed(readGuestDismissed());
    window.addEventListener('storage', sync);
    window.addEventListener('trial:guest-dismissed', sync);
    return () => {
      mounted.current = false;
      window.removeEventListener('storage', sync);
      window.removeEventListener('trial:guest-dismissed', sync);
    };
  }, []);
  const session = getAuthSessionGeneration();
  const identity = isLoggedIn && ownerId != null ? String(ownerId) : null;

  useEffect(() => {
    if (identity === null) return;
    let active = true;
    let controller;
    let sequence = 0;
    const refresh = async () => {
      if (dismissal.current.pending || dismissal.current.done || document.hidden || session !== getAuthSessionGeneration()) return;
      controller?.abort();
      controller = new AbortController();
      const request = ++sequence;
      try {
        const eligible = await apiGetTrialEligibility({ signal: controller.signal });
        if (active && request === sequence && session === getAuthSessionGeneration()) {
          if (!dismissal.current.pending && !dismissal.current.done) setResult({ identity, session, eligible });
        }
      } catch {
        if (active && request === sequence && session === getAuthSessionGeneration()) {
          setResult({ identity, session, eligible: false });
        }
      }
    };
    const invalidate = () => {
      sequence++;
      controller?.abort();
      setResult(null);
    };
    refresh();
    const timer = window.setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('auth:session-changed', invalidate);
    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('auth:session-changed', invalidate);
    };
  }, [identity, session]);

  const eligible = identity !== null && result?.identity === identity
    && result?.session === session && result?.eligible === true;
  const dismissReminder = async () => {
    if (dismissal.current.pending) return;
    setDismissError('');
    if (!isLoggedIn) {
      try { localStorage.setItem(GUEST_DISMISS_KEY, 'true'); }
      catch { setDismissError('无法保存关闭偏好，请检查浏览器存储设置'); return; }
      setGuestDismissed(true);
      window.dispatchEvent(new Event('trial:guest-dismissed'));
      return;
    }
    if (identity === null) return;
    dismissal.current.pending = true;
    setDismissing(true);
    try {
      await apiDismissTrialReminder();
      if (!mounted.current || session !== getAuthSessionGeneration()) return;
      dismissal.current.done = true;
      setResult({ identity, session, eligible: false });
    } catch (error) {
      if (mounted.current && session === getAuthSessionGeneration()) setDismissError(error.message);
    } finally {
      dismissal.current.pending = false;
      if (mounted.current) setDismissing(false);
    }
  };
  return ((!isLoggedIn && !guestDismissed) || eligible)
    ? <HomeTrialButton onDismissReminder={dismissReminder} dismissing={dismissing} dismissError={dismissError} /> : null;
}
