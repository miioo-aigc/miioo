/**
 * @file CreationCardActionButton.jsx
 * @structure-index
 *
 * 创作结果卡片共用的悬浮操作按钮，保持图标、提示和点击行为由调用方传入。
 */

import { useState } from 'react';
import { Tooltip } from '../ui';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";

export default function CreationCardActionButton({ icon, tooltip, onClick, disabled = false, integrated = false }) {
  const [hovered, setHovered] = useState(false);

  if (integrated) return <Tooltip label={tooltip} className="shrink-0"><button type="button" aria-label={tooltip} onClick={onClick} disabled={disabled}
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    style={{ width: '28px', height: '28px', padding: 0, border: 'none', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: hovered ? '#FFFFFF' : 'rgba(255,255,255,0.8)', background: hovered ? 'rgba(255,255,255,0.12)' : 'transparent', cursor: 'pointer', flexShrink: 0 }}>{icon}</button></Tooltip>;

  return (
    <div style={{ position: 'relative', flexShrink: 0 }}>
      {hovered && (
        <div style={{ position: 'absolute', bottom: 'calc(100% + 4px)', left: '50%', translate: '-50% 0', backgroundColor: '#111111', borderRadius: '4px', padding: '2px 8px', whiteSpace: 'nowrap', pointerEvents: 'none', zIndex: 10 }}>
          <span style={{ fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: '#FFFFFF' }}>{tooltip}</span>
        </div>
      )}
      <button
        type="button"
        aria-label={tooltip}
        onClick={onClick}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        disabled={disabled}
        style={{ width: '24px', height: '24px', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? '#000000B3' : '#00000080', border: 'none', cursor: 'pointer', flexShrink: 0, transition: 'background-color 0.15s' }}
      >
        {icon}
      </button>
    </div>
  );
}
