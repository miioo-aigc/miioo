/** Shared illustration for voice selection; legacy empty-page layout removed. */
function EmptyIconShell({ children }) {
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="cei-bg" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" stopOpacity="0.12" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0.04" />
        </linearGradient>
        <linearGradient id="cei-stroke" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" stopOpacity="0.24" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0.08" />
        </linearGradient>
        <linearGradient id="cei-icon" x1="18" y1="20" x2="46" y2="44" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#B7C0CC" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="56" height="56" rx="28" fill="url(#cei-bg)" />
      <rect x="4.5" y="4.5" width="55" height="55" rx="27.5" stroke="url(#cei-stroke)" />
      {children}
    </svg>
  );
}

export function CreationEmptyIconImage() {
  return (
    <EmptyIconShell>
      {/* 图片边框 */}
      <rect x="17" y="21" width="30" height="23" rx="2.5" stroke="url(#cei-icon)" strokeWidth="1.5" strokeOpacity="0.9" />
      {/* 太阳 */}
      <circle cx="23.5" cy="27.5" r="2.5" stroke="url(#cei-icon)" strokeWidth="1.5" strokeOpacity="0.9" />
      {/* 山形折线 */}
      <path d="M17 38 L24 31 L29 36 L34 29 L47 40" stroke="url(#cei-icon)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" strokeOpacity="0.9" />
      {/* Sparkle */}
      <path d="M42 20L42.8 22.2L45 23L42.8 23.8L42 26L41.2 23.8L39 23L41.2 22.2L42 20Z" fill="#2DC3E1" fillOpacity="0.85" />
    </EmptyIconShell>
  );
}

export function CreationEmptyIconDubbing() {
  return (
    <EmptyIconShell>
      {/* 麦克风主体 */}
      <rect x="27" y="18" width="10" height="16" rx="5" stroke="url(#cei-icon)" strokeWidth="1.5" strokeOpacity="0.9" />
      {/* 麦克风支架弧线 */}
      <path d="M22 31 C22 37 42 37 42 31" stroke="url(#cei-icon)" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.9" />
      {/* 支架竖线 */}
      <line x1="32" y1="37" x2="32" y2="43" stroke="url(#cei-icon)" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.9" />
      {/* 底座横线 */}
      <line x1="27" y1="43" x2="37" y2="43" stroke="url(#cei-icon)" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.9" />
      {/* Sparkle */}
      <path d="M42 20L42.8 22.2L45 23L42.8 23.8L42 26L41.2 23.8L39 23L41.2 22.2L42 20Z" fill="#2DC3E1" fillOpacity="0.85" />
    </EmptyIconShell>
  );
}

