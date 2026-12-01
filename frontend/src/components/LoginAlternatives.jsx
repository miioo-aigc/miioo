import { useEffect, useRef, useState } from 'react';
import { startOnelinkLogin } from '../api/OnelinkAuth';
import { showGlobalToast } from '../stores/toastStore';

function OnelinkIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 184 184" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0 opacity-60 transition-opacity group-hover/onelink:opacity-100 group-disabled/onelink:opacity-40" aria-hidden="true">
      <path d="M141.463 67.1603L116.634 42.3306L42.1449 116.82L66.9744 141.649L141.463 67.1603Z" fill="#647DF5" />
      <path d="M184 60.0458V115.244C184 120.821 181.785 126.17 177.841 130.113L130.114 177.841C126.17 181.785 120.821 184 115.244 184H59.658L42.1472 166.489L66.9768 141.659L91.8061 166.489L166.295 92L141.465 67.1702L166.295 42.3408L184 60.0458Z" fill="url(#onelink-login-gradient-right)" />
      <path d="M141.464 17.511L116.635 42.3408L91.805 17.511L17.3164 92L42.1461 116.83L17.3164 141.659L0 124.343V68.3672C0 62.7901 2.21549 57.4414 6.15909 53.4978L53.4975 6.15912C57.4411 2.2155 62.7898 0 68.3669 0H123.953L141.464 17.511Z" fill="url(#onelink-login-gradient-left)" />
      <defs>
        <linearGradient id="onelink-login-gradient-right" x1="17.6125" y1="184" x2="184.213" y2="27.1735" gradientUnits="userSpaceOnUse"><stop stopColor="#797979" /><stop offset="1" stopColor="white" /></linearGradient>
        <linearGradient id="onelink-login-gradient-left" x1="8.93709" y1="133.006" x2="135.108" y2="13.1436" gradientUnits="userSpaceOnUse"><stop stopColor="white" /><stop offset="1" stopColor="#797979" /></linearGradient>
      </defs>
    </svg>
  );
}

// 登录专属入口：按设计稿呈现，认证行为由父组件传入。
export default function LoginAlternatives({ onWechat, onPhone, showHeading = true }) {
  const requestRef = useRef(null);
  const [pending, setPending] = useState(false);
  useEffect(() => () => {
    requestRef.current?.abort();
    requestRef.current = null;
  }, []);
  const handleOnelink = async () => {
    if (requestRef.current) return;
    const controller = new AbortController();
    requestRef.current = controller;
    setPending(true);
    let redirecting = false;
    try {
      const result = await startOnelinkLogin({ signal: controller.signal, isCurrent: () => requestRef.current === controller });
      redirecting = result?.redirecting === true;
    } catch (error) {
      if (!controller.signal.aborted) showGlobalToast('error', error.message || '账号登录暂时不可用，请稍后重试');
    } finally {
      if (!redirecting && requestRef.current === controller) {
        requestRef.current = null;
        setPending(false);
      }
    }
  };
  const entryClass = 'flex min-w-0 flex-1 items-center justify-center gap-[8px] h-[32px] rounded-full border border-stroke-normal bg-[#171717] text-text-secondary text-[12px] leading-[16px] cursor-pointer hover:border-stroke-accent hover:text-text-primary focus-visible:outline-[1px] focus-visible:outline-brand-main';
  return (
    <div className="flex w-full shrink-0 flex-col items-center gap-[16px] px-[32px] pb-[32px] bg-surface-modal" style={{ paddingTop: showHeading ? 24 : 8 }}>
      {showHeading && <div className="flex w-full items-center gap-[16px]">
        <span className="h-[0.5px] flex-1 bg-stroke-normal" />
        <span className="text-[12px] leading-[16px] text-text-hint">其他登录</span>
        <span className="h-[0.5px] flex-1 bg-stroke-normal" />
      </div>}
      <div className="flex w-full items-center gap-[16px]">
        <button type="button" onClick={onPhone || onWechat} className={entryClass}>
          {onPhone ? <><svg aria-hidden="true" viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg" width="16" height="16" style={{ flexShrink: 0 }}>
                  <path d="M820.413 861.229q0 25.197-10.079 46.866t-27.717 38.299-41.323 26.205-50.898 9.575l-357.795 0q-27.213 0-50.898-9.575t-41.323-26.205-27.717-38.299-10.079-46.866l0-675.276q0-25.197 10.079-47.37t27.717-38.803 41.323-26.205 50.898-9.575l357.795 0q27.213 0 50.898 9.575t41.323 26.205 27.717 38.803 10.079 47.37l0 675.276zM738.776 234.332l-455.559 0 0 577.512 455.559 0 0-577.512zM510.996 840.064q-21.165 0-36.787 15.118t-15.622 37.291q0 21.165 15.622 36.787t36.787 15.622q22.173 0 37.291-15.622t15.118-36.787q0-22.173-15.118-37.291t-37.291-15.118zM591.626 148.662q0-8.063-5.039-12.598t-11.087-4.535l-128 0q-5.039 0-10.583 4.535t-5.543 12.598 5.039 12.598 11.087 4.535l128 0q6.047 0 11.087-4.535t5.039-12.598z" fill="var(--color-text-secondary)" />
                </svg><span>手机号</span></> : <><svg viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg" width="16" height="16" className="shrink-0" aria-hidden="true"><path d="M693.12 347.264c11.776 0 23.36 0.896 35.008 2.176-31.36-146.048-187.456-254.528-365.696-254.528C163.2 94.912 0 230.656 0 403.136c0 99.52 54.272 181.248 145.024 244.736L108.8 756.864l126.72-63.488c45.312 8.896 81.664 18.112 126.912 18.112 11.392 0 22.656-0.512 33.792-1.344-7.04-24.256-11.2-49.6-11.2-76.032C385.088 475.776 521.024 347.264 693.12 347.264zM498.304 249.024c27.392 0 45.376 17.984 45.376 45.248 0 27.136-17.984 45.312-45.376 45.312-27.072 0-54.336-18.176-54.336-45.312C443.968 266.944 471.168 249.024 498.304 249.024zM244.672 339.584c-27.2 0-54.592-18.176-54.592-45.312 0-27.264 27.392-45.248 54.592-45.248S289.92 266.944 289.92 294.272C289.92 321.408 271.872 339.584 244.672 339.584zM1024 629.76c0-144.896-145.024-262.976-307.904-262.976-172.48 0-308.224 118.144-308.224 262.976 0 145.28 135.808 262.976 308.224 262.976 36.096 0 72.512-9.024 108.736-18.112l99.392 54.528-27.264-90.624C969.728 783.872 1024 711.488 1024 629.76zM616.128 584.384c-17.984 0-36.224-17.92-36.224-36.224 0-18.048 18.24-36.224 36.224-36.224 27.52 0 45.376 18.176 45.376 36.224C661.504 566.464 643.648 584.384 616.128 584.384zM815.488 584.384c-17.856 0-36.032-17.92-36.032-36.224 0-18.048 18.112-36.224 36.032-36.224 27.264 0 45.376 18.176 45.376 36.224C860.864 566.464 842.752 584.384 815.488 584.384z" fill="currentColor" /></svg><span>微信登录</span></>}
        </button>
        {/* 授权地址由后端生成，当前标签页完成授权并回到独立回调页。 */}
        <button type="button" aria-label={pending ? "正在跳转OneLinkAI登录" : "OneLinkAI登录"} aria-busy={pending} disabled={pending} onClick={handleOnelink} className={entryClass + ' group/onelink disabled:text-text-disabled'}>
          <OnelinkIcon />
          <span>OneLinkAI登录</span>
        </button>
      </div>
    </div>
  );
}
