import { useEffect, useRef } from "react";

/**
 * ConnectionPulse — 连线流光 + 卡片边界双路流光。
 *
 * 移植自 miioo 的 CanvasConnectionPulse.jsx + CanvasPulseMotion.js：
 *   - 4 层叠加 path，尾长百分比 [10, 7, 4, 1]
 *     layer0 stroke-width 5 + blur(3px) 白40%（光晕）
 *     layer1 白60% / layer2 白80% / layer3 白100%（亮头），均 2px、round 端点
 *   - stroke-dasharray = `尾长 尾长×2`，dashoffset 从 尾长 → 尾长-路径长，linear
 *   - 透明度独立播放：0 → 1(6%) → 1(96%) → 0，不干扰运动插值
 *   - 恒速：卡片绕一圈固定 600ms，由此得速度，连线段时长 = 连线长 / 速度
 */

const CARD_PULSE_DURATION = 600;

const TAILS = [10, 7, 4, 1];

/** 单层的行程参数（照搬 getCanvasPulseTravel）。 */
function travelOf(pathLength: number, tailPercent: number, speed: number) {
  const tailLength = (pathLength * tailPercent) / 100;
  return {
    tailLength,
    from: tailLength,
    to: tailLength - pathLength,
    duration: pathLength / speed,
  };
}

type PulsePathProps = {
  /** SVG path 的 d。 */
  d: string;
  /** 流光速度（px/ms）。 */
  speed: number;
  /** 播放延迟（连线跑完才轮到卡片）。 */
  delay?: number;
  /** 变化时重新播放（用它把流光和节点时间轴对齐）。 */
  playKey: number | string;
  /** 是否播放。 */
  play: boolean;
};

export function PulsePath({ d, speed, delay = 0, playKey, play }: PulsePathProps) {
  const groupRef = useRef<SVGGElement>(null);

  useEffect(() => {
    const group = groupRef.current;
    if (!group || !play || !speed) return;
    const first = group.firstElementChild as SVGPathElement | null;
    if (!first?.getTotalLength) return;

    const pathLength = first.getTotalLength();
    if (!pathLength) return;

    const animations = Array.from(group.children).flatMap((el, index) => {
      const element = el as SVGPathElement;
      const t = travelOf(pathLength, TAILS[index], speed);
      element.setAttribute("stroke-dasharray", `${t.tailLength} ${pathLength * 2}`);
      const movement = element.animate(
        [{ strokeDashoffset: `${t.from}px` }, { strokeDashoffset: `${t.to}px` }],
        { duration: t.duration, delay, fill: "both", easing: "linear" },
      );
      const opacity = element.animate(
        [
          { opacity: 0 },
          { opacity: 1, offset: 0.06 },
          { opacity: 1, offset: 0.96 },
          { opacity: 0 },
        ],
        { duration: t.duration, delay, fill: "both", easing: "linear" },
      );
      return [movement, opacity];
    });

    return () => animations.forEach((a) => a.cancel());
  }, [d, speed, delay, playKey, play]);

  return (
    <g ref={groupRef} aria-hidden="true">
      {TAILS.map((tail, index) => (
        <path key={tail} d={d} className={`cn-pulse__layer cn-pulse__layer--${index}`} />
      ))}
    </g>
  );
}

/**
 * 卡片边界的双路流光：从左中点出发，上下两条同时跑到右中点。
 * path 公式照搬原版（含 0.5px 对齐和 15.5 圆角上限）。
 */
export function cardPulsePaths(width: number, height: number) {
  const w = width - 1;
  const h = height - 1;
  const r = Math.min(15.5, w / 2, h / 2);
  const middle = (h + 0.5) / 2;
  return {
    top: `M .5 ${middle} V ${r + 0.5} Q .5 .5 ${r + 0.5} .5 H ${w - r} Q ${w} .5 ${w} ${r + 0.5} V ${middle}`,
    bottom: `M .5 ${middle} V ${h - r} Q .5 ${h} ${r + 0.5} ${h} H ${w - r} Q ${w} ${h} ${w} ${h - r} V ${middle}`,
    /** 卡片周长的近似（用于按 600ms 一圈反推速度）。 */
    perimeter: 2 * (w + h) - 8 * r + 2 * Math.PI * r,
  };
}

/** 由卡片尺寸反推恒定速度：绕卡片一圈 600ms。 */
export function pulseSpeedFor(width: number, height: number) {
  const { perimeter } = cardPulsePaths(width, height);
  // 一圈是上下两条半程，单条路径长约为周长的一半。
  return perimeter / 2 / CARD_PULSE_DURATION;
}
