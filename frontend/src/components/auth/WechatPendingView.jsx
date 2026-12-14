import { useEffect, useRef, useState } from 'react';
import {
  apiCreateWechatAccount, apiLinkWechatAccount, apiLinkWechatRecentAccount, apiSendWechatPendingOtp,
} from '../../api/auth';
import { isMioPhoneNumber } from '../../utils/MioPhoneNumber';
import { Button, TextField } from '../ui';

const candidateErrors = {
  SESSION_REQUIRED: '请先在新标签页登录要关联的账号，然后回到这里确认关联。',
  WECHAT_PENDING_NOT_FOUND: '本次微信授权已失效，请重新扫码。',
  WECHAT_PENDING_INVALID: '本次微信授权已失效，请重新扫码。',
  WECHAT_PENDING_ALREADY_COMPLETED: '本次微信授权已完成，请返回首页查看登录状态。',
  WECHAT_ALREADY_BOUND: '这个微信或目标账号已经有关联，请核对后重试。',
  EXISTING_PHONE_NOT_FOUND: '这个手机号没有已验证的现有账号。',
  INVALID_OTP: '验证码有误或已过期，请核对后重试。',
  SMS_UNAVAILABLE: '短信验证暂不可用，可以使用刚登录的账号完成关联。',
};

export default function WechatPendingView({ candidate, recentAccount = false, cancelRef, onBack, onSuccess }) {
  const [verifyPhone, setVerifyPhone] = useState(false);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [pending, setPending] = useState('');
  const [expired, setExpired] = useState(false);
  const [cooldown, setCooldown] = useState(false);
  const [message, setMessage] = useState('');
  const scope = useRef(null);
  const busy = useRef(false);
  const expiresAt = Date.parse(candidate.expiresAt);

  useEffect(() => {
    const controller = new AbortController();
    scope.current = controller;
    const cancel = () => controller.abort();
    if (cancelRef) cancelRef.current = cancel;
    const timer = setTimeout(() => setExpired(true), Math.max(0, expiresAt - Date.now()));
    return () => {
      cancel();
      clearTimeout(timer);
      if (cancelRef?.current === cancel) cancelRef.current = null;
    };
  }, [cancelRef, expiresAt]);

  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown(false), 60000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const run = async (action, operation) => {
    const signal = scope.current?.signal;
    if (!signal || signal.aborted || busy.current || Date.now() >= expiresAt) return;
    busy.current = true;
    setPending(action);
    setMessage('');
    try {
      const result = await operation({ signal });
      if (signal.aborted) return;
      if (action === 'otp') setCooldown(true);
      else onSuccess(result);
    } catch (error) {
      if (!signal.aborted && error.name !== 'AbortError') {
        setMessage(candidateErrors[error.code] ?? error.message);
      }
    } finally {
      busy.current = false;
      if (!signal.aborted) setPending('');
    }
  };

  const disabled = expired || Boolean(pending);
  const phoneValid = isMioPhoneNumber(phone);
  const { candidateToken } = candidate;

  return (
    <section aria-label="确认微信账号" className="flex w-full flex-col gap-[12px] px-[32px] pb-[24px] text-font-size-14 text-text-primary">
      <h2 className="text-font-size-16 font-font-weight-medium">确认微信账号</h2>
      <p className="text-text-secondary">{candidate.wechatNickname
        ? `选择如何使用微信「${candidate.wechatNickname}」`
        : '选择如何使用本次授权的微信'}</p>
      {verifyPhone ? (
        <form className="flex flex-col gap-[12px]" onSubmit={event => {
          event.preventDefault();
          if (phoneValid && /^\d{6}$/.test(code)) {
            void run('phone', options => apiLinkWechatAccount({ candidateToken, phoneNumber: phone, code }, options));
          }
        }}>
          <TextField aria-label="已有账号的手机号" placeholder="请输入手机号（可含 +86）" type="tel" autoComplete="tel"
            hideCounter maxLength={14} value={phone} onChange={event => setPhone(event.target.value)} disabled={disabled} />
          <TextField aria-label="短信验证码" placeholder="请输入6位验证码" inputMode="numeric" autoComplete="one-time-code"
            hideCounter maxLength={6} value={code} sanitize={value => value.replace(/\D/g, '')}
            onChange={event => setCode(event.target.value)} disabled={disabled}
            suffix={<Button variant="link" disabled={disabled || !phoneValid || cooldown}
              onClick={() => { void run('otp', options => apiSendWechatPendingOtp(phone, options)); }}>
              {pending === 'otp' ? '发送中…' : cooldown ? '已发送' : '发送验证码'}
            </Button>} />
          <Button type="submit" loading={pending === 'phone'} disabled={disabled || !phoneValid || !/^\d{6}$/.test(code)}>
            确认关联并登录
          </Button>
          <Button variant="link" disabled={Boolean(pending)} onClick={() => { setVerifyPhone(false); setMessage(''); }}>
            返回账号选择
          </Button>
        </form>
      ) : (
        <>
          <Button loading={pending === 'create'} disabled={disabled}
            onClick={() => { void run('create', options => apiCreateWechatAccount(candidateToken, options)); }}>
            创建新账号并登录
          </Button>
          <Button variant="secondary" disabled={disabled} onClick={() => { setVerifyPhone(true); setMessage(''); }}>
            关联已有手机号账号
          </Button>
        </>
      )}
      {recentAccount ? (
        <>
          <p className="text-text-secondary">也可以先在<a className="text-brand-main underline" href="/" target="_blank" rel="noopener noreferrer">新标签页登录要关联的账号</a>，再回到这里确认。</p>
          <Button variant="secondary" loading={pending === 'recent'} disabled={disabled}
            onClick={() => { void run('recent', options => apiLinkWechatRecentAccount(candidateToken, options)); }}>
            关联刚登录的账号
          </Button>
        </>
      ) : (
        !disabled && <a className="text-brand-main underline" href={`/auth/wechat/qr-complete?wechat_result=choose_account&qrcode_id=${encodeURIComponent(candidate.qrcodeId)}`}
          target="_blank" rel="noopener noreferrer">使用刚登录的账号关联</a>
      )}
      {(expired || message) && <p role="alert" className="text-text-secondary">{expired ? '本次微信授权已过期，请重新扫码。' : message}</p>}
      {onBack && <Button variant="link" disabled={Boolean(pending)} onClick={onBack}>返回登录方式</Button>}
    </section>
  );
}
