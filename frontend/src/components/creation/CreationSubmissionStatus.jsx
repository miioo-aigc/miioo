import { useEffect, useRef, useState } from 'react';
import { useToastStore } from '../../stores/toastStore';
import { Button } from '../ui';

/** Submission receipt feedback; unknown never means generation failure or permission to resend. */
export default function CreationSubmissionStatus({ submission, onQuery }) {
  const lock = useRef(false);
  const [querying, setQuerying] = useState(false);
  const [message, setMessage] = useState('');
  const submitting = submission?.state === 'submitting';
  useEffect(() => {
    if (!submitting) return;
    useToastStore.getState().showToast('正在提交，等待受理确认…', 'info');
    const id = useToastStore.getState().toast?.id;
    return () => {
      const store = useToastStore.getState();
      if (store.toast?.id === id) store.hideToast();
    };
  }, [submitting, submission?.requestId]);
  if (!submission || submitting) return null;
  const query = async () => {
    if (lock.current) return;
    lock.current = true; setQuerying(true); setMessage('');
    try {
      const receipt = await onQuery(submission.requestId);
      if (!receipt) setMessage('暂未确认受理结果，请稍后再次查询。请勿重复提交。');
    } catch (error) { setMessage(error.message || '查询失败，请重试'); }
    finally { lock.current = false; setQuerying(false); }
  };
  return <div role="status" aria-live="polite" className="flex shrink-0 flex-wrap items-center gap-[12px] px-[24px] py-[12px] text-font-size-12 text-text-hint">
    <span>{message || submission.error || '受理结果尚未确认，请查询原请求。'}</span>
    {submission.state === 'unknown' && <Button variant="link" loading={querying} disabled={querying} onClick={query}>查询受理结果</Button>}
  </div>;
}
