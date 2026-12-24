import React, { useEffect, useState } from 'react';
import { Button } from '../components/ui/Button';
import { editLease } from '../api/canvas';
import { canvasEditors } from '../api/canvasEditors';
import './CanvasEditGate.css';

export default function CanvasEditGate({ canvasId, back, children }) {
  const [status, setStatus] = useState('checking');
  const [attempt, setAttempt] = useState({ action: 'acquire' });
  useEffect(() => {
    const token = crypto.randomUUID();
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('canvas:' + canvasId) : null;
    let stopped = false, active = false, busy = false, timer, deadline;
    function drop(next) {
      if (stopped) return;
      stopped = true;
      clearInterval(timer);
      clearTimeout(deadline);
      if (canvasEditors.get(canvasId)?.token === token) canvasEditors.delete(canvasId);
      if (next) setStatus(next);
      if (active && next !== 'blocked') void editLease(canvasId, 'release', token).catch(() => {});
    }
    const lost = () => drop('blocked');
    async function check() {
      if (stopped || busy) return;
      busy = true;
      const started = Date.now();
      try {
        const granted = await editLease(canvasId, active ? 'renew' : attempt.action, token);
        if (stopped) {
          if (granted) void editLease(canvasId, 'release', token).catch(() => {});
          return;
        }
        if (!granted) return lost();
        clearTimeout(deadline);
        deadline = setTimeout(() => drop('failed'), Math.max(0, started + 55000 - Date.now()));
        if (!active) {
          active = true;
          canvasEditors.set(canvasId, { token, lost });
          timer = setInterval(check, 15000);
          setStatus('editing');
          channel?.postMessage('changed');
        }
      } catch {
        if (!active) drop('failed');
      } finally { busy = false; }
    }
    const verify = () => { if (active) void check(); };
    const leave = () => drop('failed');
    const restore = event => { if (event.persisted) setAttempt({ action: 'acquire' }); };
    if (channel) channel.onmessage = verify;
    window.addEventListener('focus', verify);
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', restore);
    queueMicrotask(check);
    return () => {
      drop();
      channel?.close();
      window.removeEventListener('focus', verify);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', restore);
    };
  }, [canvasId, attempt]);
  if (status === 'editing') return children;
  const blocked = status === 'blocked';
  return <div className="canvas-edit-gate">
    {status === 'checking' ? <span role="status">正在打开画布…</span> :
      <section role="alertdialog" aria-modal="true" aria-labelledby="canvas-edit-title" aria-describedby="canvas-edit-note">
        <h2 id="canvas-edit-title">{blocked ? '画布已在别处打开' : '暂时无法确认编辑权限'}</h2>
        <p id="canvas-edit-note">{blocked ? '仅支持一处编辑。在此编辑后，其他页面将停止编辑，未保存的修改可能丢失。' : '请检查网络连接后重试。'}</p>
        <div className="flex justify-center gap-[12px]">
          {blocked && <Button type="button" variant="secondary" size="large" onClick={() => window.location.replace('/')}>回到首页</Button>}
          {!blocked && back && <Button type="button" variant="secondary" size="large" onClick={() => back()}>返回首页</Button>}
          <Button type="button" variant="accent" size="large" onClick={() => { setStatus('checking'); setAttempt({ action: blocked ? 'takeover' : 'acquire' }); }}>
            {blocked ? '在此编辑' : '重新连接'}
          </Button>
        </div>
      </section>}
  </div>;
}
