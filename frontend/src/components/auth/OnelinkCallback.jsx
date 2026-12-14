import { useEffect, useRef, useState } from 'react';
import {
  apiBindCurrentOnelinkAccount, apiCancelOnelink, apiCreateOnelinkAccount, apiGetOnelinkPending,
  apiLinkOnelinkAccount, apiLinkOnelinkRecentAccount, apiReadRecentOnelinkTarget, apiRefreshOnelinkProfile,
  apiSendOnelinkExistingOtp, startOnelinkLogin, verifyOnelinkCallbackSession,
} from '../../api/OnelinkAuth';
import { CALLBACK_MESSAGES, getOwnedOnelinkFlow, ONELINK_CALLBACK_PATH } from '../../utils/OnelinkLoginFlow';
import Button from '../ui/Button';
import OnelinkPhonePanel from './OnelinkPhonePanel';
import brandLogo from '../../assets/miioo-brand-logo.svg';

const actionErrors = {
  SESSION_REQUIRED: '请返回首页重新登录后再试。',
  EXISTING_PHONE_NOT_FOUND: '这个手机号没有已验证的现有账号。',
  INVALID_OTP: '验证码有误或已过期，请核对后重试。',
  ONELINK_PENDING_NOT_FOUND: '本次万联授权未完成或已过期。',
  ONELINK_PENDING_INVALID: '本次万联授权已变化或过期，请重新登录。',
  ONELINK_PENDING_ALREADY_COMPLETED: '本次授权已经完成，请返回首页核对登录状态。',
  ONELINK_ALREADY_BOUND: '此万联身份或目标账号已有其他关联，请核对后重试。',
  ONELINK_UNAVAILABLE: '万联登录暂不可用，请联系管理员。',
  SMS_UNAVAILABLE: '短信验证暂不可用，请稍后重试。',
};

const goHome = () => window.location.replace('/');

// 首次账号选择沿用 562401ed 的布局。候选数据只保存在当前页面。
export default function OnelinkCallback({ capture }) {
  const { flowId, intent, result } = capture;
  const readSession = result === 'logged_in' || result === 'bound';
  const readPending = Boolean(flowId && ['choose_account', 'confirm_bind', 'invalid_state', 'resume'].includes(result));
  const [screen, setScreen] = useState(readSession || readPending ? 'loading' : 'error');
  const [error, setError] = useState(null);
  const [readVersion, setReadVersion] = useState(0);
  const [candidate, setCandidate] = useState(null);
  const [recentTarget, setRecentTarget] = useState(null);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const action = useRef(null);
  const completion = useRef(null);

  useEffect(() => {
    if (!readSession && !readPending) return;
    const controller = new AbortController();
    const { signal } = controller;
    void Promise.resolve().then(async () => {
      signal.throwIfAborted();
      if (readSession) {
        await verifyOnelinkCallbackSession(flowId, { signal });
        if (!signal.aborted) goHome();
        return;
      }
      const pending = await apiGetOnelinkPending(flowId, { signal });
      if (!signal.aborted) {
        setCandidate(pending);
        setScreen(pending.intent === 'bind' ? 'confirmBind' : 'choice');
      }
    }).catch(reason => {
      if (!signal.aborted) {
        setError(reason);
        setScreen('error');
      }
    });
    return () => controller.abort();
  }, [flowId, readPending, readSession, readVersion]);

  useEffect(() => () => action.current?.abort(), []);
  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(() => setSeconds(value => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  async function run(operation) {
    if (action.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    action.current = controller;
    setBusy(true);
    setError(null);
    try {
      await operation({ signal });
    } catch (reason) {
      if (!signal.aborted) {
        if (recentTarget && ['ONELINK_TARGET_CHANGED', 'SESSION_REQUIRED'].includes(reason.code)) {
          setRecentTarget(null);
          setScreen('choice');
        }
        setError(reason);
      }
    } finally {
      if (!signal.aborted) setBusy(false);
      action.current = null;
    }
  }

  const cancelOwned = async options => {
    if (flowId && getOwnedOnelinkFlow()?.id === flowId) await apiCancelOnelink(flowId, options);
  };
  const leave = () => run(async options => {
    await cancelOwned(options);
    goHome();
  });
  const restart = () => run(async options => {
    if (error?.code !== 'ONELINK_FLOW_ACTIVE') await cancelOwned(options);
    await startOnelinkLogin({ ...options, intent, replaceFlowId: error?.flowId });
  });
  const retryRead = () => {
    setError(null);
    setScreen('loading');
    setReadVersion(version => version + 1);
  };
  const finish = operation => run(async options => {
    if (!completion.current) {
      completion.current = await operation(options);
      window.history.replaceState(null, '', ONELINK_CALLBACK_PATH);
    }
    await apiRefreshOnelinkProfile(completion.current.userId, options);
    if (!options.signal.aborted) goHome();
  });
  const chooseExistingAccount = () => run(async options => {
    const target = await apiReadRecentOnelinkTarget(candidate.expiresAt, options);
    if (options.signal.aborted) return;
    setRecentTarget(target);
    setScreen(target ? 'confirmBind' : 'link');
  });
  const confirmBinding = () => finish(options => recentTarget
    ? apiLinkOnelinkRecentAccount(flowId, candidate.candidateToken, { ...options, expectedIdentity: recentTarget })
    : apiBindCurrentOnelinkAccount(flowId, candidate.candidateToken, options));

  const changedSessionMessage = screen === 'link'
    ? '登录状态已变化，请返回首页重新登录。'
    : '登录状态已变化，可以重新检查本次授权。';
  const message = error
    ? actionErrors[error.code] ?? (error.name === 'AbortError' ? changedSessionMessage : error.message)
    : screen === 'error' ? CALLBACK_MESSAGES[result] : '';
  const requestId = error?.requestId;
  const canReplace = error?.code === 'ONELINK_FLOW_ACTIVE';

  const pendingAlreadyCleared = readPending && error?.code === 'ONELINK_PENDING_NOT_FOUND';
  const completionUncertain = candidate && error && (error.isNetworkError || error.status === undefined
    || error.status >= 500 || error.code === 'ONELINK_PENDING_ALREADY_COMPLETED');
  const canRecoverSession = pendingAlreadyCleared || completionUncertain;
  const recheck = () => run(async options => {
    await verifyOnelinkCallbackSession(flowId, options);
    if (!options.signal.aborted) goHome();
  });

  if (screen === 'link') return (
    <main className="flex min-h-screen items-center justify-center bg-surface-base p-[24px]">
      <OnelinkPhonePanel phone={phone} code={code} busy={busy} seconds={seconds} error={message} requestId={requestId}
        onPhone={event => { setPhone(event.target.value.trim().replace(/^\+86/, '').slice(0, 11)); setCode(''); }}
        onCode={event => setCode(event.target.value.replace(/\D/g, ''))}
        onHome={leave} onBack={() => { setScreen('choice'); setError(null); }}
        onSend={() => run(async options => {
          await apiSendOnelinkExistingOtp(flowId, candidate.candidateToken, phone, options);
          if (!options.signal.aborted) setSeconds(60);
        })}
        onSubmit={() => {
          if (!/^\d{6}$/.test(code)) {
            setError(new Error('请输入6位短信验证码。'));
            return;
          }
          finish(options => apiLinkOnelinkAccount(flowId, {
            candidateToken: candidate.candidateToken, phoneNumber: phone, code,
          }, options));
        }}
      />
    </main>
  );

  const titles = {
    loading: '正在核对万联授权', choice: '首次使用 onelinkai 登录',
    confirmBind: '确认关联万联账号', error: '登录未完成',
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-base p-[24px]">
      <section className="relative w-[400px] max-w-full rounded-[20px] bg-surface-modal px-[32px] pt-[44px] pb-[32px] text-text-primary">
        <button type="button" aria-label="关闭并返回首页" onClick={leave} disabled={busy}
          className="absolute right-[20px] top-[20px] flex size-[24px] items-center justify-center text-text-secondary hover:text-text-primary focus-visible:outline-1 focus-visible:outline-brand-main">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 3L13 13M13 3L3 13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
        </button>
        <button type="button" aria-label="返回首页" onClick={leave} disabled={busy}
          className="mx-auto mb-[24px] block cursor-pointer rounded-[4px] focus-visible:outline-1 focus-visible:outline-brand-main">
          <img src={brandLogo} alt="miioo" width="80" height="25" className="block" />
        </button>
        <h1 className="mb-[24px] text-center text-[20px]">{titles[screen]}</h1>
        <div className={screen === 'choice' ? 'flex flex-col gap-[40px]' : 'flex flex-col gap-[16px]'}>
          {screen === 'loading' && <p role="status">正在验证授权信息，请稍候…</p>}
          {candidate && screen !== 'choice' && <p className="text-center text-[14px] text-text-secondary">万联账号 {candidate.onelinkSubMasked}{recentTarget && `，关联至 ${recentTarget.name || recentTarget.displayId}`}</p>}
          {screen === 'choice' && (
            <>
              <p className="flex flex-[0_1_auto] h-[24px] items-center justify-center text-center text-[14px] text-text-secondary">已有 miioo 账号请选择关联，以继续使用原有项目。</p>
              <div className="flex items-center gap-[16px]">
                <Button variant="secondary" className="min-w-0 flex-1" disabled={busy}
                  onClick={() => finish(options => apiCreateOnelinkAccount(flowId, candidate.candidateToken, options))}>创建新账号</Button>
                <Button variant="accent" className="min-w-0 flex-1" disabled={busy}
                  onClick={chooseExistingAccount}>关联已有账号</Button>
              </div>
            </>
          )}
          {screen === 'confirmBind' && <Button variant="accent" disabled={busy}
            onClick={confirmBinding}>确认关联当前账号</Button>}
          {message && <p role="alert" className="break-words text-center text-[14px] text-text-secondary">{message}</p>}
          {canReplace && <p className="text-[14px] text-text-secondary">在此重新开始会使原流程失效。</p>}
          {requestId && <p className="break-all text-[12px] text-text-secondary">请求编号 {requestId}</p>}
          {screen === 'error' && (readSession || readPending) &&
            <Button variant="secondary" disabled={busy} onClick={retryRead}>{readSession ? '重新检查登录状态' : '重新检查本次授权'}</Button>}
          {canRecoverSession && <Button variant="secondary" disabled={busy}
            onClick={recheck}>核对当前登录状态</Button>}
          {screen === 'error' ? (
            <div className="flex items-center gap-[16px]">
              <Button variant="secondary" className="flex-1" disabled={busy} onClick={leave}>返回首页</Button>
              <Button variant="accent" className="flex-1" disabled={busy} onClick={restart}>{canReplace ? '在此重新开始' : flowId ? '取消并重新登录' : '重新登录'}</Button>
            </div>
          ) : screen !== 'loading' && screen !== 'choice' && <Button variant="link" disabled={busy} onClick={leave}>取消授权并返回首页</Button>}
        </div>
      </section>
    </main>
  );
}
