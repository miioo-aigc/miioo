import React, { useEffect, useRef, useState } from 'react';
import { beginHandoff, holderFor, recordHolder, resolveLease } from './canvasLease.js';
import { Button } from '../components/ui/Button';
import { editLease } from '../api/canvas';
import { canvasEditors } from '../api/canvasEditors';
import './CanvasEditGate.css';

export default function CanvasEditGate({ canvasId, back, children }) {
  const [status, setStatus] = useState('checking');
  const [opened, setOpened] = useState(false);
  const retry = useRef(null);
  useEffect(() => {
    const token = crypto.randomUUID();
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('canvas:' + canvasId) : null;
    const key = 'canvas:departure:' + canvasId;
    let stopped = false, active = false, busy = false, timer, deadline, until = 0;
    let blockedBy, previous, own, failures = 0, uncertain = false;
    let ready = false, unlock;
    const done = new Promise(resolve => { unlock = resolve; });
    function remember(confirmed, matched) {
      if (!own || stopped) return;
      try { recordHolder(sessionStorage, key, own, confirmed, matched); } catch { /* 存储不可用 */ }
    }
    const send = (action, expected) => editLease(canvasId, action, token, expected);
    const release = () => { void send('release').catch(() => {}); };
    function leave(event) {
      if (event?.persisted) return;
      if (stopped) return;
      stopped = true;
      unlock();
      clearTimeout(timer);
      clearTimeout(deadline);
      if (canvasEditors.get(canvasId)?.token === token) canvasEditors.delete(canvasId);
      if (!blockedBy && (active || busy || uncertain)) {
        release();
      }
    }
    const lost = () => {
      if (stopped || blockedBy) return;
      until = 0;
      setStatus('checking');
      void check();
    };
    async function check(expected) {
      if (!ready || stopped || busy || blockedBy) return;
      clearTimeout(timer);
      if (active && Date.now() >= until) setStatus('checking');
      busy = true;
      const started = Date.now();
      try {
        const { granted, holderId } = await resolveLease((action, holder) => {
          if (action === 'takeover' || (action === 'acquire' && !previous)) remember(false, expected ? undefined : holder);
          return send(action, holder);
        }, {
          resume: active || uncertain, expected, previous, cancelled: () => stopped,
        });
        if (stopped) {
          if (granted) release();
          return;
        }
        uncertain = false;
        failures = 0;
        previous = undefined;
        clearTimeout(deadline);
        if (!granted) {
          blockedBy = holderId;
          until = 0;
          setStatus('blocked');
          return;
        }
        remember(true);
        until = started + 55000;
        if (until <= Date.now()) {
          uncertain = true;
          timer = setTimeout(verify, 0);
          return;
        }
        deadline = setTimeout(lost, until - Date.now());
        timer = setTimeout(verify, 15000);
        if (!active) {
          active = true;
          canvasEditors.set(canvasId, { token, lost, writable: () => !stopped && Date.now() < until });
          setOpened(true);
          channel?.postMessage('changed');
        }
        setStatus('editing');
      } catch {
        if (stopped) return;
        uncertain = true;
        failures++;
        if (Date.now() >= until && failures >= 3) setStatus('failed');
        timer = setTimeout(verify, Math.min(failures * 1500, 10000));
      } finally { busy = false; }
    }
    retry.current = () => {
      if (busy) return;
      const expected = blockedBy;
      blockedBy = undefined;
      if (expected) { active = false; setOpened(false); }
      failures = 0;
      setStatus('checking');
      void check(expected);
    };
    const verify = () => { void check(); };
    const visible = () => { if (!document.hidden) verify(); };
    const restore = event => { if (event.persisted) verify(); };
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('online', verify);
    if (channel) channel.onmessage = verify;
    window.addEventListener('focus', verify);
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', restore);
    queueMicrotask(async () => {
      if (stopped) return;
      try {
        own = await holderFor(token);
        previous = await beginHandoff({ key, own, storage: sessionStorage, locks: navigator.locks,
          reload: performance.getEntriesByType('navigation')[0]?.type === 'reload',
          done, cancelled: () => stopped });
      } catch { /* 无法证明旧页面已退出时，保留普通申请 */ }
      ready = true;
      verify();
    });
    return () => {
      leave();
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('online', verify);
      channel?.close();
      window.removeEventListener('focus', verify);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', restore);
    };
  }, [canvasId]);
  const blocked = status === 'blocked';
  return <>{opened && children}{status !== 'editing' && <div className="canvas-edit-gate">
    {status === 'checking' ? <span role="status">{opened ? '正在恢复编辑权限…' : '正在打开画布…'}</span> :
      <section role="alertdialog" aria-modal="true" aria-labelledby="canvas-edit-title" aria-describedby="canvas-edit-note">
        <h2 id="canvas-edit-title">{blocked ? '画布已在别处打开' : '暂时无法确认编辑权限'}</h2>
        <p id="canvas-edit-note">{blocked ? '仅支持一处编辑。在此编辑后，其他页面将停止编辑，未保存的修改可能丢失。' : '请检查网络连接后重试。'}</p>
        <div className="flex justify-center gap-[12px]">
          {blocked && <Button type="button" variant="secondary" size="large" onClick={() => window.location.replace('/')}>回到首页</Button>}
          {!blocked && back && <Button type="button" variant="secondary" size="large" onClick={() => back()}>返回首页</Button>}
          <Button type="button" variant="accent" size="large" onClick={() => retry.current()}>
            {blocked ? '在此编辑' : '重新连接'}
          </Button>
        </div>
      </section>}
  </div>}</>;
}
