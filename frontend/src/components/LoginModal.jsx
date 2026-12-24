import { useState, useEffect, useRef, useCallback } from 'react';
import { sendVerificationCode, loginWithPhone } from '../api/auth';
import { getAuthSessionGeneration } from '../api/request';
import { startWechatQrFlow } from './auth/WechatQrFlow';
import WechatPendingView from './auth/WechatPendingView';
import { Button } from './ui';
import WechatOfficialQr from './WechatOfficialQr';
import LoginAlternatives from './LoginAlternatives';
import { showGlobalToast } from '../stores/toastStore';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";
const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";

function BrandLogo() {
  return (
    <svg width="80" height="25" viewBox="0 0 80 25" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ width: 70, height: 25, display: 'block', flexShrink: 0 }}>
      <path d="M28.3 7.265H32.862V24.161H28.3V7.265Z" fill="#FFFFFF" />
      <path d="M35.903 7.265H40.465V24.161H35.903V7.265Z" fill="#FFFFFF" />
      <path d="M15.206 21.204C15.206 22.837 13.882 24.16 12.249 24.16C10.616 24.16 9.292 22.837 9.292 21.204C9.292 19.571 10.616 18.247 12.249 18.247C13.882 18.247 15.206 19.571 15.206 21.204Z" fill="#00D4FF" />
      <path fillRule="evenodd" clipRule="evenodd" d="M0 24.161L0 3.295H0.056H0.472C1.175 5.75 2.626 7.89 4.562 9.453V24.161H0Z" fill="#FFFFFF" />
      <path fillRule="evenodd" clipRule="evenodd" d="M24.498 24.161H19.936V9.453C21.872 7.89 23.323 5.75 24.026 3.295H24.442H24.498L24.498 24.161Z" fill="#FFFFFF" />
      <path d="M55.333 15.713C55.333 13.847 53.82 12.334 51.954 12.334C50.087 12.334 48.575 13.847 48.575 15.713C48.575 17.579 50.087 19.092 51.954 19.092V24.161C47.288 24.161 43.506 20.378 43.506 15.713C43.506 11.047 47.288 7.265 51.954 7.265C56.619 7.265 60.401 11.047 60.401 15.713C60.401 20.378 56.619 24.161 51.954 24.161V19.092C53.82 19.092 55.333 17.579 55.333 15.713Z" fill="#FFFFFF" />
      <path d="M74.931 15.713C74.931 13.847 73.418 12.334 71.552 12.334C69.686 12.334 68.173 13.847 68.173 15.713C68.173 17.579 69.686 19.092 71.552 19.092V24.161C66.887 24.161 63.105 20.378 63.105 15.713C63.105 11.047 66.887 7.265 71.552 7.265C76.218 7.265 80 11.047 80 15.713C80 20.378 76.218 24.161 71.552 24.161V19.092C73.418 19.092 74.931 17.579 74.931 15.713Z" fill="#FFFFFF" />
      <path d="M35.734 0C37.274 0 38.522 1.248 38.522 2.788C38.522 4.327 37.274 5.575 35.734 5.575C35.243 5.575 34.783 5.449 34.382 5.226C35.239 4.75 35.818 3.837 35.818 2.788C35.818 1.739 35.239 0.825 34.382 0.349C34.783 0.127 35.243 0 35.734 0Z" fill="#00D4FF" style={{ opacity: '0.4' }} />
      <path d="M38.437 0C39.977 0 41.225 1.248 41.225 2.788C41.225 4.327 39.977 5.575 38.437 5.575C37.947 5.575 37.486 5.449 37.086 5.226C37.942 4.75 38.522 3.837 38.522 2.788C38.522 1.739 37.942 0.825 37.086 0.349C37.486 0.127 37.947 0 38.437 0ZM35.814 2.938C35.813 2.958 35.812 2.979 35.81 2.999C35.812 2.979 35.813 2.958 35.814 2.938Z" fill="#00D4FF" style={{ opacity: '0.2' }} />
      <path d="M35.818 2.788C35.818 4.327 34.57 5.575 33.03 5.575C31.491 5.575 30.243 4.327 30.243 2.788C30.243 1.248 31.491 0 33.03 0C34.57 0 35.818 1.248 35.818 2.788Z" fill="#00D4FF" style={{ opacity: '0.6' }} />
      <path d="M33.115 2.788C33.115 4.327 31.867 5.575 30.327 5.575C28.788 5.575 27.54 4.327 27.54 2.788C27.54 1.248 28.788 0 30.327 0C31.867 0 33.115 1.248 33.115 2.788Z" fill="#00D4FF" />
      <path fillRule="evenodd" clipRule="evenodd" d="M12.249 12.165C17.842 12.165 22.559 8.416 24.026 3.295H24.442C24.479 3.684 24.498 4.078 24.498 4.477C24.498 11.242 19.014 16.727 12.249 16.727C5.484 16.727 0 11.242 0 4.477C0 4.078 0.019 3.684 0.056 3.295H0.472C1.939 8.416 6.656 12.165 12.249 12.165Z" fill="#FFFFFF" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M2.667 2.667L13.333 13.333" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M2.667 13.333L13.333 2.667" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ModalHeader({ onClose }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 16,
        justifyContent: 'space-between',
        width: '100%',
        flexShrink: 0,
        paddingTop: 24,
        paddingBottom: 24,
        paddingLeft: 32,
        paddingRight: 32,
        position: 'relative',
        backgroundColor: '#161616',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          paddingTop: 24,
          paddingBottom: 24,
          flex: 1,
          gap: 4,
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            height: 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-start',
            fontFamily: FONT_MEDIUM,
            fontWeight: 500,
            color: '#FFFFFF',
            fontSize: 20,
            lineHeight: '24px',
          }}
        >
          欢迎登录
        </div>
        <BrandLogo />
      </div>
      <button
        type="button"
        onClick={onClose}
        style={{
          position: 'absolute',
          top: 16,
          right: 32,
          padding: 0,
          margin: 0,
          border: 0,
          background: 'transparent',
          cursor: 'pointer',
          width: 16,
          height: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <CloseIcon />
      </button>
    </div>
  );
}

function SendCodeButton({ phone, disabled: externalDisabled, onError, isCurrent }) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const timerRef = useRef(null);
  const pending = useRef(false);
  const [sending, setSending] = useState(false);
  const lifecycle = useRef(0);
  useEffect(() => () => { lifecycle.current++; }, []);

  const disabled = sending || countdown > 0 || externalDisabled;

  const backgroundColor = disabled ? '#161616' : pressed ? '#111111' : hovered ? '#1D1E1E' : '#161616';
  const borderColor = disabled ? '#FFFFFF0D' : pressed ? '#FFFFFF14' : hovered ? '#FFFFFF1F' : '#FFFFFF0D';
  const textColor = disabled ? '#FFFFFF33' : pressed ? '#FFFFFF99' : hovered ? '#FFFFFF' : '#FFFFFFCC';

  const handleClick = async () => {
    if (disabled || pending.current || !isCurrent()) return;
    pending.current = true;
    setSending(true);
    const version = lifecycle.current;
    const generation = getAuthSessionGeneration();
    const current = () => version === lifecycle.current && isCurrent() && generation === getAuthSessionGeneration();
    try {
      await sendVerificationCode(phone);
      if (current()) setCountdown(60);
    } catch (err) {
      if (current()) onError?.(err.message || '发送验证码失败，请稍后重试');
    } finally {
      pending.current = false;
      if (current()) setSending(false);
    }
  };

  useEffect(() => {
    if (countdown <= 0) return;
    timerRef.current = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timerRef.current);
  }, [countdown]);

  return (
    <button
      type="button"
      disabled={disabled}
      style={{
        display: 'flex',
        alignItems: 'center',
        height: 24,
        flexShrink: 0,
        borderRadius: 6,
        paddingLeft: 8,
        paddingRight: 8,
        gap: 4,
        boxShadow: disabled || pressed ? 'none' : '#00000066 3px 3px 8px',
        backgroundColor,
        border: `1px solid ${borderColor}`,
        outline: '1px solid #00000080',
        cursor: disabled ? 'default' : 'pointer',
        transition: 'background-color 120ms ease, border-color 120ms ease, box-shadow 120ms ease',
      }}
      onMouseEnter={() => !disabled && setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        setPressed(false);
      }}
      onMouseDown={() => !disabled && setPressed(true)}
      onMouseUp={() => setPressed(false)}
      onClick={handleClick}
    >
      <div style={{ fontFamily: FONT, color: textColor, fontSize: 12, lineHeight: '16px', transition: 'color 120ms ease', minWidth: 24, textAlign: 'center' }}>
        {countdown > 0 ? `${countdown}s` : '获取'}
      </div>
    </button>
  );
}

function TextInput({ placeholder, value, onChange, suffix, error, onBlur, onKeyDown, onPaste, inputMode }) {
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);

  const borderColor = error ? '#F75F5F' : focused ? '#2DC3E1' : hovered ? 'rgba(255,255,255,0.2)' : '#FFFFFF14';

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        height: 36,
        paddingLeft: 12,
        paddingRight: 6,
        borderRadius: 8,
        justifyContent: 'space-between',
        alignSelf: 'stretch',
        flexShrink: 0,
        backgroundColor: '#1D1E1E',
        border: `1px solid ${borderColor}`,
        outline: '1px solid #00000080',
        boxShadow: focused ? '0px 0px 10px #2DC3E150' : 'none',
        mixBlendMode: focused ? 'lighten' : 'normal',
        transition: 'border-color 120ms ease, box-shadow 120ms ease',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <input
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        inputMode={inputMode}
        className="placeholder:text-[#FFFFFF66]"
        style={{
          flex: 1,
          minWidth: 0,
          background: 'transparent',
          border: 0,
          outline: 'none',
          fontFamily: FONT,
          color: '#FFFFFF',
          fontSize: 14,
          lineHeight: '18px',
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          onBlur?.();
        }}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
      />
      {suffix}
    </div>
  );
}

function Field({ label, placeholder, value, onChange, suffix, error, errorText, onBlur, onKeyDown, onPaste, inputMode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4, alignSelf: 'stretch', padding: 0 }}>
      <div style={{ alignSelf: 'stretch', fontFamily: FONT, color: '#FFFFFF99', fontSize: 14, lineHeight: '18px' }}>{label}</div>
      <TextInput placeholder={placeholder} value={value} onChange={onChange} suffix={suffix} error={error} onBlur={onBlur} onKeyDown={onKeyDown} onPaste={onPaste} inputMode={inputMode} />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 0, paddingLeft: 13, paddingRight: 13, alignSelf: 'stretch', opacity: error && errorText ? 1 : 0 }}>
        <div style={{ width: 'fit-content', fontFamily: FONT, color: '#F75F5F', fontSize: 14, lineHeight: '18px' }}>{errorText || ''}</div>
      </div>
    </div>
  );
}

function PrimaryButton({ children, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        height: 40,
        borderRadius: 8,
        paddingLeft: 16,
        paddingRight: 16,
        gap: 4,
        justifyContent: 'center',
        alignSelf: 'stretch',
        flexShrink: 0,
        backgroundColor: '#2DC3E1',
        backgroundImage: 'linear-gradient(in oklab 107.50999999999999deg, oklab(84.6% -0.114 0.031 / 30%) 8.14%, oklab(84.6% -0.114 0.031 / 0%) 54.48%)',
        border: '1px solid #FFFFFF33',
        outline: '1px solid #00000080',
        cursor: 'pointer',
      }}
    >
      <div style={{ fontFamily: FONT_MEDIUM, fontWeight: 500, color: '#090909', fontSize: 16, lineHeight: '20px' }}>{children}</div>
    </button>
  );
}

function Agreement({ checked, onToggle }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: 0 }}>
      <button
        type="button"
        onClick={onToggle}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 0,
          padding: 2,
          border: 0,
          background: 'transparent',
          cursor: 'pointer',
        }}
      >
        <div
          style={{
            width: 16,
            height: 16,
            borderRadius: 4,
            flexShrink: 0,
            backgroundColor: checked ? '#2DC3E1' : '#090909',
            border: '1px solid #FFFFFF33',
            outline: '1px solid #00000080',
            position: 'relative',
          }}
        >
          {checked && (
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }}>
              <path d="M3.333 8L6.667 11.333L13.333 4.667" stroke="#090909" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </div>
      </button>
      <div style={{ fontFamily: FONT, color: '#FFFFFF99', fontSize: 12, lineHeight: '16px' }}>
        登录即表示您同意并遵守{' '}
        <a
          href="https://gcn0je6sgrhe.feishu.cn/wiki/FIspwGURtikxiwk28svc4thOn9c?from=from_copylink"
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: 'inherit', textDecoration: 'none', cursor: 'pointer' }}
          onMouseEnter={(e) => { e.target.style.textDecoration = 'underline'; }}
          onMouseLeave={(e) => { e.target.style.textDecoration = 'none'; }}
        >
          《用户协议》
        </a>
        {' '}与{' '}
        <a
          href="https://gcn0je6sgrhe.feishu.cn/wiki/LKlewdQJ0iaYVmkOPXVc4PWgnoc?from=from_copylink"
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: 'inherit', textDecoration: 'none', cursor: 'pointer' }}
          onMouseEnter={(e) => { e.target.style.textDecoration = 'underline'; }}
          onMouseLeave={(e) => { e.target.style.textDecoration = 'none'; }}
        >
          《隐私政策》
        </a>
      </div>
    </div>
  );
}

function PhoneLoginView({ onLogin, onChangeTab, onShowToast, cancelRef }) {
  const operationVersion = useRef(0);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    const cancel = () => { operationVersion.current++; active.current = false; };
    cancelRef.current = cancel;
    return () => { cancel(); if (cancelRef.current === cancel) cancelRef.current = null; };
  }, [cancelRef]);
  const isSmsCurrent = () => active.current;
  const loginPending = useRef(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [agreed, setAgreed] = useState(true);
  const [phoneError, setPhoneError] = useState(false);
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [codeError, setCodeError] = useState(false);

  const validatePhone = (value) => /^1\d{10}$/.test(value);

  const handlePhoneChange = (e) => {
    const value = e.target.value;
    setPhone(value);
    if (phoneTouched) setPhoneError(!validatePhone(value));
  };

  const handlePhoneBlur = () => {
    setPhoneTouched(true);
    setPhoneError(!validatePhone(phone));
  };

  const handleCodeChange = (e) => {
    const digits = e.target.value.replace(/\D/g, '');
    setCode(digits);
  };

  const handleCodeKeyDown = (e) => {
    if (e.key === ' ') e.preventDefault();
  };

  const handleCodePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text');
    const digits = pasted.replace(/\D/g, '');
    setCode(digits);
  };

  const handleCodeBlur = () => {
    setCodeError(code.length > 0 && !/^\d+$/.test(code));
  };

  const handleLogin = async () => {
    if (loginPending.current) return;
    if (!agreed) {
      onShowToast('error', '请先阅读并同意用户协议和隐私政策');
      return;
    }
    if (!validatePhone(phone)) {
      setPhoneTouched(true);
      setPhoneError(true);
      return;
    }
    if (!code.trim()) {
      onShowToast('error', '请输入验证码');
      return;
    }
    if (!/^\d+$/.test(code)) {
      onShowToast('error', '验证码只能包含数字');
      return;
    }
    loginPending.current = true;
    setLoggingIn(true);
    const version = operationVersion.current;
    const isCurrent = () => version === operationVersion.current;
    try {
      const data = await loginWithPhone(phone, code, { isCurrent });
      if (!isCurrent()) return;
      if (data?.status !== true) throw new Error('登录结果未确认，请重新登录');
      await onLogin();
    } catch (error) {
      if (isCurrent() && error.name !== 'AbortError') {
        onShowToast('error', error.message || '登录失败，请重试');
      }
    } finally {
      loginPending.current = false;
      if (isCurrent()) setLoggingIn(false);
    }
  };

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 24, width: '100%', paddingLeft: 32, paddingRight: 32, backgroundColor: '#161616' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4, alignSelf: 'stretch', padding: 0 }}>
          <Field
            label="手机号"
            placeholder="请输入11位数字手机号"
            value={phone}
            onChange={handlePhoneChange}
            onBlur={handlePhoneBlur}
            error={phoneError}
            errorText="请输入正确格式的手机号"
          />
          <Field
            label="验证码"
            placeholder="请输入短信验证码"
            value={code}
            onChange={handleCodeChange}
            onKeyDown={handleCodeKeyDown}
            onPaste={handleCodePaste}
            onBlur={handleCodeBlur}
            error={codeError}
            errorText="验证码只能包含数字"
            suffix={<SendCodeButton key={phone} isCurrent={isSmsCurrent} phone={phone} disabled={!validatePhone(phone)} onError={(msg) => onShowToast?.('error', msg)} />}
            inputMode="numeric"
          />
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, justifyContent: 'space-between', width: '100%', backgroundColor: '#161616', padding: '24px 32px' }}>
        <PrimaryButton onClick={handleLogin}>{loggingIn ? '登录中…' : '登录'}</PrimaryButton>
        <Agreement checked={agreed} onToggle={() => setAgreed((value) => !value)} />
      </div>
      <LoginAlternatives onWechat={() => onChangeTab('wechat')} />
    </>
  );
}

function WechatView({ onBackToPhone, onLoginSuccess, onCandidate, onRecheckSession, cancelRef }) {
  const [agreed, setAgreed] = useState(true);
  const [flowKey, setFlowKey] = useState(0);
  const [qrStatus, setQrStatus] = useState({ kind: 'loading' });
  const [authUrl, setAuthUrl] = useState('');
  const flowRef = useRef(null);

  useEffect(() => {
    if (!agreed) return;
    const flow = startWechatQrFlow({
      onQr: setAuthUrl, onCandidate, onSuccess: onLoginSuccess, onRecheckSession, onStatus: setQrStatus,
    });
    flowRef.current = flow;
    cancelRef.current = flow.stop;
    return () => {
      flow.stop();
      flowRef.current = null;
      if (cancelRef.current === flow.stop) cancelRef.current = null;
    };
  }, [agreed, flowKey, onCandidate, onLoginSuccess, onRecheckSession, cancelRef]);

  const refresh = () => {
    flowRef.current?.stop();
    setAuthUrl('');
    setQrStatus({ kind: 'loading' });
    setFlowKey(key => key + 1);
  };

  const handleQrError = useCallback((error) => {
    flowRef.current?.stop();
    setAuthUrl('');
    setQrStatus({ kind: 'refresh', message: error.message });
  }, []);

  const handleAgreement = () => {
    flowRef.current?.stop();
    setAuthUrl('');
    setQrStatus({ kind: 'loading' });
    setAgreed(value => !value);
  };

  const { kind, message } = qrStatus;
  const showQr = agreed && authUrl && ['ready', 'checking', 'paused'].includes(kind);

  return (
    <>
      <div className="flex min-h-0 w-full flex-1 flex-col items-center px-[32px]">
        <div className="relative min-h-0 w-full flex-1 overflow-hidden rounded-[8px]">
          {showQr ? (
            <WechatOfficialQr authUrl={authUrl} onError={handleQrError} />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-[8px] bg-surface-modal px-[16px] text-center text-font-size-14 text-text-secondary" role="status">
              {!agreed ? '请同意用户协议和隐私政策后扫码' : kind === 'loading' ? '正在获取微信二维码…' : message}
              {agreed && kind === 'refresh' && <Button variant="link" onClick={refresh}>重新获取二维码</Button>}
            </div>
          )}
        </div>
        {showQr && message && (
          <div className="flex flex-col items-center gap-[4px] py-[4px] text-center text-font-size-12 text-text-secondary" role="status">
            {message}
            {kind === 'paused' && <Button variant="link" onClick={() => flowRef.current?.retry()}>继续检查本次扫码</Button>}
          </div>
        )}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, justifyContent: 'space-between', width: '100%', backgroundColor: '#161616', padding: '8px 32px', flexShrink: 0 }}>
        <Agreement checked={agreed} onToggle={handleAgreement} />
      </div>
      <LoginAlternatives onPhone={onBackToPhone} showHeading={false} />
    </>
  );
}

export default function LoginModal({ open, onClose, onSuccess, onWechatActivity, onRecheckSession }) {
  if (!open) return null;
  return <LoginSession onClose={onClose} onSuccess={onSuccess} onWechatActivity={onWechatActivity} onRecheckSession={onRecheckSession} />;
}

function LoginSession({ onClose, onSuccess, onWechatActivity, onRecheckSession }) {
  const [tab, setTab] = useState('phone');
  const [candidate, setCandidate] = useState(null);
  const cancelLoginRef = useRef(null);

  useEffect(() => () => onWechatActivity?.(false), [onWechatActivity]);

  const showToast = useCallback((type, message) => {
    showGlobalToast(type, message);
  }, []);

  const handleClose = useCallback(() => {
    cancelLoginRef.current?.();
    onClose();
  }, [onClose]);

  const handleLoginSuccess = useCallback(identity => {
    onSuccess?.(identity);
    handleClose();
  }, [handleClose, onSuccess]);

  const changeTab = next => {
    cancelLoginRef.current?.();
    onWechatActivity?.(next === 'wechat');
    setCandidate(null);
    setTab(next);
  };

  return (
    <>
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 110, // 高于官方示例工作区（100）
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(0,0,0,0.4)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
      }}
      // 2026-10-23：遮罩不触发关闭；保留关闭按钮和登录成功后的自动关闭。
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          borderRadius: 16,
          overflowX: 'hidden',
          overflowY: 'auto',
          width: 400,
          maxWidth: 'calc(100vw - 32px)',
          maxHeight: 'calc(100dvh - 32px)',
          backgroundColor: 'var(--color-surface-modal)',
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', width: '100%', height: !candidate && tab === 'wechat' ? 529 : undefined, flexShrink: 0, padding: 0, backgroundColor: '#161616' }}>
          <ModalHeader onClose={handleClose} />
          {candidate ? (
            <WechatPendingView candidate={candidate} cancelRef={cancelLoginRef} onSuccess={handleLoginSuccess} onBack={() => changeTab('phone')} />
          ) : tab === 'phone' ? (
            <PhoneLoginView cancelRef={cancelLoginRef} onLogin={handleLoginSuccess} onChangeTab={changeTab} onShowToast={showToast} />
          ) : (
            <WechatView cancelRef={cancelLoginRef} onBackToPhone={() => changeTab('phone')} onLoginSuccess={handleLoginSuccess} onCandidate={setCandidate} onRecheckSession={onRecheckSession} />
          )}
        </div>
      </div>
    </div>
    </>
  );
}
