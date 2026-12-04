/** Shared tabs retained for asset navigation. */
export function CreationTabBar({ tabs, activeTab, onChange, font, fontMedium, ariaLabel = '创作类型', paddingBottom = 0 }) {
  return (
    <div role="tablist" aria-label={ariaLabel} style={{ display: 'flex', alignItems: 'baseline', gap: '24px', paddingTop: '16px', paddingLeft: '24px', paddingBottom, flex: '1 1 0%', alignSelf: 'stretch' }}>
      {tabs.map(({ key, label }) => {
        const isActive = key === activeTab;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(key)}
            className={`transition-colors duration-150 ${isActive ? 'text-white-100' : 'text-white-60 hover:text-white-80'}`}
            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', padding: 0, border: 'none', background: 'transparent', cursor: 'pointer', outline: 'none' }}
          >
            <span style={{ fontFamily: isActive ? fontMedium : font, fontWeight: isActive ? 500 : 400, fontSize: '16px', lineHeight: isActive ? '20px' : '18px', whiteSpace: 'pre' }}>
              {label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
