/** 团队管理未开放占位：静态矢量插画，无请求或业务副作用。 */
export default function TeamComingSoon() {
  return (
    <section aria-label="团队管理" className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[24px] overflow-y-auto px-[24px] py-[32px]">
      <svg aria-hidden="true" focusable="false" viewBox="0 0 280 220" className="h-[220px] w-[280px] max-w-full shrink-0" fill="none">
        <ellipse cx="140" cy="112" rx="100" ry="78" fill="var(--color-brand-main)" opacity="0.04" />
        <ellipse cx="140" cy="112" rx="112" ry="40" transform="rotate(-28 140 112)" stroke="var(--color-brand-main)" strokeOpacity="0.16" strokeDasharray="4 8" />
        <g stroke="var(--color-brand-main)" strokeLinecap="round">
          <path d="M62 56v12m-6-6h12M215 132v10m-5-5h10" opacity="0.6" />
          <path d="M198 43v6m-3-3h6M78 150v6m-3-3h6" opacity="0.3" />
        </g>
        <circle cx="229" cy="77" r="3" fill="var(--color-brand-main)" opacity="0.4" />
        <circle cx="48" cy="117" r="2" fill="white" opacity="0.25" />
        <g transform="translate(140 105) rotate(32)">
          <path d="M-15 48Q-22 78 0 96Q22 78 15 48" fill="var(--color-brand-main)" opacity="0.15" />
          <path d="M-8 49Q-12 66 0 80Q12 66 8 49" fill="var(--color-brand-main)" opacity="0.6" />
          <path d="M-23 3Q-47 18-44 47L-22 35M23 3Q47 18 44 47L22 35" fill="var(--color-brand-main)" fillOpacity="0.3" stroke="var(--color-brand-main)" strokeOpacity="0.65" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M0-72C-24-55-32-15-26 18L-18 39H18L26 18C32-15 24-55 0-72Z" fill="#B9C5CC" />
          <path d="M0-72V39H18L26 18C32-15 24-55 0-72Z" fill="#8D9CA6" />
          <path d="M0-72Q-14-61-22-39Q0-30 22-39Q14-61 0-72Z" fill="var(--color-brand-main)" />
          <circle cy="-12" r="17" fill="#263B45" stroke="#D3DEE3" strokeWidth="4" />
          <circle cy="-12" r="11" fill="var(--color-brand-main)" fillOpacity="0.65" />
          <path d="M-6-17Q-3-22 3-21" stroke="white" strokeOpacity="0.6" strokeWidth="2" strokeLinecap="round" />
          <path d="M-18 39H18L14 48H-14Z" fill="#526873" />
          <path d="M0 14V44" stroke="var(--color-brand-main)" strokeWidth="6" strokeLinecap="round" />
        </g>
      </svg>
      <p className="m-0 shrink-0 text-center text-font-size-14 leading-[20px] text-text-secondary">团队管理功能即将上线</p>
    </section>
  );
}
