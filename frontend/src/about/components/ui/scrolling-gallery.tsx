import { useEffect, useRef, useState } from "react";
import { Feature03Stage } from "./feature03-stage";
import { ViewportScopeContext } from "./canvas-nodes/VisibilityGate";

/**
 * ScrollingGallery — 横向无限滚动带，支持手动左右拖拽。
 *
 * 内容是 feature03-stage.tsx 的「散落展示位」：一块 4273×720 的深色画布上按设计稿
 * 绝对坐标摆开 11 个演示（视频 / 音频 / 文本 / 图簇 / 生成中 / 输入框…），扁平地
 * 一起平移 —— 带内不做任何分层视差，分层感来自画布本身的错落排布。
 *
 * 实现要点（与改造前一致）：
 *   - JS（requestAnimationFrame）驱动 translate3d，而非 CSS 关键帧：这样手动拖拽
 *     与自动滚动能共用同一个 offset，松手后从当前位置继续。
 *   - 同一份画布渲染两份并首尾相接，offset 对「一份宽度」取模归一到 (-half, 0]，
 *     接缝永远落在屏幕之外，循环处看不出断点。一份的宽度由 feature03-stage.tsx 的
 *     STAGE_REPEAT 决定（内容跨度 + 100px 接缝）。
 *   - 两份画布相隔 4235px，而预载边距只有 400px 量级，所以同一时刻只有一份里的
 *     展示位真正处在屏幕上。WebGL 展示位（生成卡 / 发送按钮）的挂载与否交给
 *     VisibilityGate 决定，它观察的是整条带子的竖向位置：带子在屏幕上就保持挂载，
 *     横向拖动不会重建；带子竖向滚出视口才释放上下文。判定依据和原因见该组件。
 */

// 自动滚动速度（px/秒），向左为正。
const AUTO_SPEED = 30;

export function ScrollingGallery() {
  const trackRef = useRef<HTMLDivElement>(null);
  // 初始 offset 为 0：这时 01 号卡离带子左边缘正好 87px，与设计稿的静态画框一致。
  const offsetRef = useRef(0);
  const halfWidthRef = useRef(0);
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  // 交给 VisibilityGate 的观察目标：整条带子（不是带子里某个展示位）。
  // 展示位是横向滚动的，按自身与视口的交叠判定会让它们在拖动中反复重建，
  // 每次重建都是一次 WebGL 上下文重建 + 着色器重编译 → 拖动时闪黑帧。
  const maskRef = useRef<HTMLDivElement>(null);
  const [gateScope, setGateScope] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setGateScope(maskRef.current);
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const measure = () => {
      halfWidthRef.current = track.scrollWidth / 2;
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(track);

    // offset 规整到 (-half, 0]，保证两份始终覆盖可视区、接缝不可见。
    const wrap = (x: number) => {
      const half = halfWidthRef.current;
      if (half <= 0) return x;
      let v = x % half;
      if (v > 0) v -= half;
      return v;
    };

    let raf = 0;
    let prev = performance.now();
    const tick = (now: number) => {
      const dt = (now - prev) / 1000;
      prev = now;
      if (!draggingRef.current) {
        offsetRef.current = wrap(offsetRef.current - AUTO_SPEED * dt);
      }
      track.style.transform = `translate3d(${offsetRef.current}px, 0, 0)`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    // ── 拖拽：跟随指针水平位移 ──
    const onPointerDown = (e: PointerEvent) => {
      draggingRef.current = true;
      lastXRef.current = e.clientX;
      track.setPointerCapture(e.pointerId);
      track.style.cursor = "grabbing";
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      const dx = e.clientX - lastXRef.current;
      lastXRef.current = e.clientX;
      offsetRef.current = wrap(offsetRef.current + dx);
    };
    const endDrag = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      if (track.hasPointerCapture(e.pointerId)) {
        track.releasePointerCapture(e.pointerId);
      }
      track.style.cursor = "grab";
    };

    track.addEventListener("pointerdown", onPointerDown);
    track.addEventListener("pointermove", onPointerMove);
    track.addEventListener("pointerup", endDrag);
    track.addEventListener("pointercancel", endDrag);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      track.removeEventListener("pointerdown", onPointerDown);
      track.removeEventListener("pointermove", onPointerMove);
      track.removeEventListener("pointerup", endDrag);
      track.removeEventListener("pointercancel", endDrag);
    };
  }, []);

  return (
    <ViewportScopeContext.Provider value={gateScope}>
      <div ref={maskRef} className="gallery-mask w-full overflow-hidden">
        <div
          ref={trackRef}
          className="flex w-max cursor-grab touch-pan-y select-none"
          style={{ willChange: "transform" }}
        >
          <Feature03Stage />
          <Feature03Stage />
        </div>
      </div>
    </ViewportScopeContext.Provider>
  );
}
