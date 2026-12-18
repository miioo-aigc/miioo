import { useState } from 'react';

export function renderDiagnostic(error, info) {
  const message = String(error?.message || '');
  const category = /Maximum update depth|Too many re-renders|Minified React error #185/.test(message)
    ? '更新循环' : error instanceof TypeError ? '类型异常' : error instanceof RangeError ? '范围异常' : '渲染异常';
  // 只取构建文件及行列号，不复制原始错误、链接、节点数据或用户输入。
  const frames = [...String(info?.componentStack || '').matchAll(/\/([a-zA-Z0-9_-]{1,80}\.jsx?:\d+:\d+)/g)];
  return [category, ...frames.slice(0, 4).map((frame) => frame[1])].join(' ');
}

export default function RenderDiagnostic({ detail }) {
  const [status, setStatus] = useState('');
  if (!detail) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(detail);
      setStatus('已复制');
    } catch { setStatus(detail); }
  };
  return <div className="nodrag nopan mt-2 break-all text-xs">
    <button type="button" onClick={copy}>复制错误信息</button>
    {status && <div role="status" className="select-text">{status}</div>}
  </div>;
}
