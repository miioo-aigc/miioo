import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

/**
 * VisibilityGate — 只有画廊整条带子还在屏幕上时，才挂载展示位里的真实内容。
 *
 * 为什么需要：画廊为了无缝循环把整条画布复制两份，而几个展示位里是 WebGL 着色器
 * （DotOrbit + MeshGradient + PulsingBorder）。浏览器对同时存在的 WebGL 上下文有
 * 上限（常见 16 个），所以整条带子竖向滚出屏幕后应当把上下文交还回去。
 *
 * 判定只看带子的竖向位置，不看横向 —— 这是这里的关键：画廊本身是横向滚动的，
 * 若按围观元素自身与视口的交叠判定（左右各留 400px 预载边距），每个展示位每越过
 * 一次边界就要卸载重建一次，循环接缝处两份副本互换 DOM 身份时更是整片重建。
 * 重建即重建 WebGL 上下文、重新编译着色器，而新画布在首帧画出来之前是空的
 * （容器底色是纯黑），于是拖动过程中会反复闪出黑帧。
 *
 * 现在由外层画廊通过 ViewportScopeContext 提供「整条带子」这个元素来观察：
 * 带子在屏幕上就一直挂载，横向怎么拖都不重建；带子竖向离开视口（±400px）才释放。
 * 没有提供 scope 时退回观察自身 —— 那种用法下元素不会横向长距离移动，行为不变。
 */
export const ViewportScopeContext = createContext<HTMLElement | null>(null);

/** 竖向预载边距：带子在视口上下各 400px 以内就先挂载好，滑进视野时已经就绪。 */
const PRELOAD_PX = 400;

export function VisibilityGate({
  width,
  height,
  children,
}: {
  width: number;
  height: number;
  children: ReactNode;
}) {
  const scope = useContext(ViewportScopeContext);
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const target = scope ?? ref.current;
    if (!target) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) setVisible(e.isIntersecting);
      },
      { root: null, rootMargin: `${PRELOAD_PX}px 0px`, threshold: 0 },
    );
    io.observe(target);
    return () => io.disconnect();
  }, [scope]);

  return (
    <div ref={ref} style={{ width, height, flexShrink: 0 }}>
      {visible ? children : null}
    </div>
  );
}
