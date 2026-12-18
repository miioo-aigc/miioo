import CreationAudioEditIcon from './CreationAudioEditIcon';

/** 二次编辑共用图标：卡片、会话标签、详情和编辑入口使用相同图形。 */
const PATHS = {
  '局部重绘': <><circle cx="7" cy="7" r="5" strokeDasharray="2 2" /><path d="m9 11 3-7 2 1-4 6-2 2-1-1Z" /></>,
  '智能超清': <><path d="M8 2H3a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V8M11 1v4m-2-2h4M5 11V7m0 2h3m0-2v4M11 8v3" /></>,
  '消除笔': <><path d="m9 2 5 5-7 7H3l-2-2 8-10ZM5 7l5 5M7 14h7" /></>,
  '扩图': <><rect x="4" y="4" width="8" height="8" strokeDasharray="2 2" /><path d="M1 5V1h4m6 0h4v4M1 11v4h4m6 0h4v-4" /></>,
  '裁剪': <path d="M4 1v10a1 1 0 0 0 1 1h10M1 4h10a1 1 0 0 1 1 1v10" />,
  '翻转': <><path d="M8 1v14" strokeDasharray="2 2" /><path d="m2 4 4 4-4 4V4Zm12 0-4 4 4 4V4Z" /></>,
  '多机位': <><circle cx="8" cy="8" r="2" /><path d="M3 3h2M2 2v3m9-2h2m1-1v3M3 13h2m-3-2v3m9-1h2m1-2v3M8 2v2m0 8v2M2 8h2m8 0h2" /></>,
  '去字幕': <><rect x="1.5" y="3" width="13" height="10" rx="1" /><path d="M4 7h3m2 0h3M4 10h8M2 1l12 14" /></>,
  '选帧': (
    <g strokeLinecap="butt">
      <path opacity="0.6" d="M8.38096 12.3819L2.51207 13.6294L0.640869 4.82605L3.57531 4.20231L4.30892 4.04638" />
      <path opacity="0.8" d="M7.5 12H4.5V3H10.5V3.79344" />
      <rect x="9.78113" y="3.27368" width="6" height="9" transform="rotate(18 9.78113 3.27368)" />
    </g>
  ),
  '剪辑': <><rect x="2" y="3" width="12" height="10" rx="1" /><path d="M5 3v10m6-10v10M2 6h3m-3 4h3m6-4h3m-3 4h3M8 1v14" strokeDasharray="2 2" /></>,
  '截取': <><circle cx="4" cy="4" r="2" /><circle cx="4" cy="12" r="2" /><path d="m6 5 8 8M6 11l8-8" /></>,
  '变速': <><path d="M13 6a6 6 0 1 0 1 3M8 2v2m-6 4h2m4 4v2m4-6h2M8 8l5-5" /><circle cx="8" cy="8" r="1" /></>,
};
export default function CreationDetailEditIcon({ label, size = 16 }) {
  if (label === '截取' || label === '变速') return <CreationAudioEditIcon label={label} size={size} />;
  return <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, color: 'inherit' }}><g transform={label === '局部重绘' ? 'translate(-0.8 -0.8) scale(1.1)' : label === '扩图' ? 'translate(1.12 1.12) scale(0.86)' : undefined} strokeWidth={label === '局部重绘' ? 1.5 / 1.1 : label === '扩图' ? 1.5 / 0.86 : undefined}>{PATHS[label]}</g></svg>;
}
