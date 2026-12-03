import { CreationTabBar } from '../creation/CreationToolbar';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba PuHuiTi 2.0',system-ui,sans-serif";
const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba PuHuiTi 2.0',system-ui,sans-serif";

export function AssetsTabBar({ tabs, active, onChange }) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'baseline',
      gap: '24px',
      paddingTop: '16px',
      paddingLeft: '24px',
      paddingRight: '24px',
      height: '48px',
    }}>
      {tabs.map((tab) => {
        const isActive = tab.key === active;
        return (
          <button
            key={tab.key}
            type="button"
            className={`transition-colors duration-150 ${isActive ? 'text-white-100' : 'text-white-60 hover:text-white-80'}`}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '4px',
              background: 'none',
              border: 'none',
              padding: 0,
              cursor: 'pointer',
              fontFamily: isActive ? FONT_MEDIUM : FONT,
              fontSize: '14px',
              lineHeight: '18px',
            }}
            onClick={() => onChange(tab.key)}
          >
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function AssetsModuleTabBar({ tabs, active, onChange }) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      flexShrink: 0,
      borderBottom: '1px solid var(--color-stroke-normal)',
    }}>
      <CreationTabBar
        tabs={tabs.map((tab) => ({ key: tab.key, label: tab.label }))}
        activeTab={active}
        onChange={onChange}
        font={FONT}
        fontMedium={FONT_MEDIUM}
        ariaLabel="资产模块"
        paddingBottom="16px"
      />
    </div>
  );
}
