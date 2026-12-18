import { useState } from 'react';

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
