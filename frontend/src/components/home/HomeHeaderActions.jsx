import { useHoverPressState } from '../../hooks/useHoverPressState';

/**
 * @file HomeHeaderActions.jsx
 * @structure-index
 *
 * ─── 组件职责 ─────────────────────────────────────────────────────
 *   LoginButton  首页和工作流顶栏的稳定动作展示
 *
 * ─── 依赖边界 ─────────────────────────────────────────────────────
 *   仅通过 onClick 接收登录动作；hover/pressed 展示状态在本组件内维护
 *   指针状态复用 hooks/useHoverPressState，不读取 Home 页面状态、API 或 Store
 *
 * ─── 更新记录 ─────────────────────────────────────────────────────
 *   2026-07-17  抽离 hover/pressed 指针状态 Hook，保持两个按钮的视觉和动作契约不变
 */

export function LoginButton({ onClick, label = '登录' }) {
  const { hovered, pressed, pointerProps } = useHoverPressState();

  return (
    <button
      type="button"
      className="flex flex-col h-[36px] shrink-0 rounded-full p-[1px] relative overflow-hidden cursor-pointer border-0 bg-transparent"
      style={{
        boxShadow: pressed ? 'none' : '#00000066 3px 3px 8px',
        transition: 'box-shadow 120ms ease',
      }}
      onClick={onClick}
      {...pointerProps}
    >
      {/* outer gradient layers */}
      <span className="absolute inset-0 rounded-full" style={{ backgroundImage: 'linear-gradient(in oklab 148.76deg, oklab(100% 0 0 / 70%) 3.64%, oklab(56.7% 0 0 / 30%) 42.81%)', opacity: pressed ? 0 : hovered ? 0 : 1, transition: 'opacity 150ms ease' }} />
      <span className="absolute inset-0 rounded-full" style={{ backgroundImage: 'linear-gradient(in oklab 183.38deg, oklab(100% 0 0 / 90%) -10.72%, oklab(56.7% 0 0 / 30%) 41.97%)', opacity: hovered && !pressed ? 1 : 0, transition: 'opacity 150ms ease' }} />
      <span className="absolute inset-0 rounded-full" style={{ backgroundImage: 'linear-gradient(in oklab 228.51deg, oklab(100% 0 0 / 40%) 11.17%, oklab(56.7% 0 0 / 30%) 45.43%)', opacity: pressed ? 1 : 0, transition: 'opacity 150ms ease' }} />

      {/* inner fill */}
      <div className="flex items-center grow shrink basis-[0%] rounded-full px-[20px] gap-[4px] self-stretch relative overflow-hidden">
        <span className="absolute inset-0 rounded-full" style={{ backgroundImage: 'linear-gradient(in oklab 180deg, oklab(23.1% 0 0) 0%, oklab(0% 0 0) 100%)', opacity: pressed ? 0 : hovered ? 0 : 1, transition: 'opacity 150ms ease' }} />
        <span className="absolute inset-0 rounded-full" style={{ backgroundImage: 'linear-gradient(in oklab 183.84deg, oklab(38% 0 0) 5.46%, oklab(0% 0 0) 108.34%)', opacity: hovered && !pressed ? 1 : 0, transition: 'opacity 150ms ease' }} />
        <span className="absolute inset-0 rounded-full" style={{ backgroundImage: 'linear-gradient(in oklab 183.84deg, oklab(9.1% 0 0) 5.46%, oklab(0% 0 0) 108.34%)', opacity: pressed ? 1 : 0, transition: 'opacity 150ms ease' }} />
        <span className="inline-block w-max shrink-0 font-['AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif] text-white text-sm/4.5 relative">{label}</span>
      </div>
    </button>
  );
}


export default LoginButton;
