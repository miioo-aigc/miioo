import { SpecularButton } from '../ui';

/** 首页、工作流和关于页共用登录入口；只接收动作与文案。 */
export function LoginButton({ onClick, label = '登录' }) {
  return (
    <SpecularButton
      onClick={onClick}
      radius={9999}
      className="h-[36px] shrink-0 rounded-full px-[21px] py-0 text-[14px] leading-[18px]"
      style={{ backgroundImage: 'linear-gradient(in oklab 180deg, oklab(23.1% 0 0) 0%, oklab(0% 0 0) 100%)', height: 36, padding: '0 21px', fontSize: 14, lineHeight: '18px', borderRadius: '9999px', fontFamily: "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif", border: '1px solid var(--color-stroke-normal)' }}
    >
      {label}
    </SpecularButton>
  );
}

export default LoginButton;
