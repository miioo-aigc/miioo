import { useRef, useState } from 'react';
import { Button } from '../ui';

/** Submission receipt feedback; unknown never means generation failure or permission to resend. */
export default function CreationSubmissionStatus({ submission, onQuery }) {
  const lock = useRef(false);
  const [querying, setQuerying] = useState(false);
  const [message, setMessage] = useState('');
  if (!submission) return null;
  const query = async () => {
    if (lock.current) return;
    lock.current = true; setQuerying(true); setMessage('');
    try {
      const receipt = await onQuery(submission.requestId);
      if (!receipt) setMessage('暂未确认受理结果，请稍后再次查询。请勿重复提交。');
    } catch (error) { setMessage(error.message || '查询失败，请重试'); }
    finally { lock.current = false; setQuerying(false); }
  };
  return <div role="status" aria-live="polite" className="mx-auto mb-[12px] flex max-w-[960px] items-center gap-[12px] text-font-size-12 text-text-hint">
    <span>{submission.state === 'submitting' ? '正在提交，等待受理确认…' : message || submission.error || '受理结果尚未确认，请查询原请求。'}</span>
    {submission.state === 'unknown' && <Button variant="link" loading={querying} disabled={querying} onClick={query}>查询受理结果</Button>}
  </div>;
}
