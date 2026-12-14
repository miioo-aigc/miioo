import { useEffect, useRef, useState } from 'react';
import { apiGetWechatPendingForQr } from '../../api/auth';
import { notifyWechatCookieRecheck } from '../../api/request';
import { Button } from '../ui';
import WechatPendingView from './WechatPendingView';
import { readWechatReturnQrId } from './WechatQrFlow';

function PendingAccountPage({ qrcodeId }) {
  const [candidate, setCandidate] = useState(null);
  const [readError, setReadError] = useState(null);
  const [readVersion, setReadVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    apiGetWechatPendingForQr(qrcodeId, { signal }).then(result => {
      if (!signal.aborted) setCandidate(result);
    }).catch(error => {
      if (!signal.aborted) setReadError(error);
    });
    return () => controller.abort();
  }, [qrcodeId, readVersion]);

  if (candidate) {
    return <WechatPendingView candidate={candidate} recentAccount onSuccess={() => window.location.replace('/')} />;
  }
  const canRetry = readError?.name === 'AbortError';
  let message = readError?.message ?? '正在读取微信授权结果…';
  if (canRetry) message = '登录会话已变化，请重新检查本次扫码。';
  if (readError?.status === 401 || readError?.code === 'WECHAT_PENDING_NOT_FOUND') {
    message = '本次二维码的微信授权无法确认，请回到首页重新扫码。';
  }
  return (
    <div className="flex flex-col items-start gap-[8px] px-[32px] text-text-secondary">
      <p role="status">{message}</p>
      {canRetry && <Button variant="link" onClick={() => {
        setReadError(null);
        setReadVersion(version => version + 1);
      }}>重新检查本次扫码</Button>}
    </div>
  );
}

export default function WechatQrComplete() {
  const notified = useRef(false);
  const embedded = window.self !== window.top;
  const params = new URLSearchParams(window.location.search);
  const failed = params.has('error');
  const awaitingChoice = params.get('wechat_result') === 'choose_account';
  const qrcodeId = !embedded && !failed && awaitingChoice ? readWechatReturnQrId(params) : null;
  useEffect(() => {
    if (!embedded || failed || awaitingChoice || notified.current) return;
    notified.current = true;
    // The navigation only suggests that the browser Cookie might have changed.
    // Each tab verifies identity through Mio. The QR still requires its own poll.
    notifyWechatCookieRecheck();
  }, [awaitingChoice, embedded, failed]);

  if (embedded) return null;

  const chooseAccount = !failed && awaitingChoice && qrcodeId;
  return (
    <main className="flex min-h-dvh items-center justify-center px-[16px]">
      <div className="flex w-full max-w-[400px] flex-col gap-[16px] rounded-[16px] bg-surface-modal py-[24px] text-text-primary">
        {chooseAccount ? <PendingAccountPage qrcodeId={qrcodeId} /> : (
          <p className="px-[32px] text-text-secondary">{failed ? '微信授权未完成，请返回首页重新扫码。' : '请返回发起扫码的登录窗口查看结果。'}</p>
        )}
        <a className="mx-[32px] text-brand-main underline" href="/">返回首页</a>
      </div>
    </main>
  );
}
