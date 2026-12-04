import { useEffect, useRef, useState } from "react";

/**
 * useTypewriter — 「光标输入后打字」的循环时间轴。
 *
 * 只服务输入框自己的一个小循环：空着闪一会儿光标 → 一个字一个字打出来 →
 * 打完停住让人读完 → 清空重来。
 *
 * 做法：一个随 rAF 推进的虚拟时钟，并且只在「已打出的字数」变化时才 setState ——
 * 每帧 setState 会让这张 600×182 的卡片每秒重渲染 60 次，而它所在的画廊本身还在
 * 横向滚动。
 *
 * 阶段（按字数算，所以换文案不用改时长）：
 *   ① idle    0            – 900ms        空置：只有光标在闪
 *   ② typing  900ms        – +N×speed     逐字打出
 *   ③ hold    打完         – +holdMs      停住（够读完整句）
 *   ④ clear   回到 ①
 *
 * prefers-reduced-motion 下不打字：直接给出整句，光标也不闪（caret 恒为 false）。
 * 这是内容本身，不能因为关掉动效就看不到文案。
 */

type TypewriterOptions = {
  /** 每个字的间隔（毫秒）。中文按字算，60ms ≈ 每秒 16 字，接近真人手速。 */
  speedMs?: number;
  /** 开打前空置、只闪光标的时长。 */
  leadMs?: number;
  /** 打完之后停住的时长 —— 要留足读完整句的时间。 */
  holdMs?: number;
};

type TypewriterState = {
  /** 当前已经「打」出来的那一截文案。 */
  typed: string;
  /** 是否显示光标。打字中和空置时显示，停住读的那段不显示。 */
  caret: boolean;
  /** 是否一个字都还没打（调用处据此决定文字颜色是占位灰还是正文白）。 */
  empty: boolean;
};

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

export function useTypewriter(
  text: string,
  { speedMs = 60, leadMs = 900, holdMs = 2_600 }: TypewriterOptions = {},
): TypewriterState {
  // 中文要按「字」切而不是按 UTF-16 码元切，否则 emoji / 代理对会被劈成两半。
  const chars = Array.from(text);
  const total = chars.length;
  const cycleMs = leadMs + total * speedMs + holdMs;

  const [count, setCount] = useState(0);
  const lastRef = useRef(-1);

  useEffect(() => {
    if (window.matchMedia(REDUCED_MOTION).matches) {
      setCount(total);
      return;
    }

    const started = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const t = (now - started) % cycleMs;
      // lead 之前是 0；lead 之后按时间换算字数，并夹在 total 上（hold 段就停在满格）。
      const n = t < leadMs ? 0 : Math.min(total, Math.floor((t - leadMs) / speedMs));
      if (n !== lastRef.current) {
        lastRef.current = n;
        setCount(n);
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [cycleMs, leadMs, speedMs, total]);

  const done = count >= total;
  return {
    typed: chars.slice(0, count).join(""),
    // 打完就收起光标：满格的 hold 段里再闪，看起来像「卡住了」而不是「输入完了」。
    caret: !done,
    empty: count === 0,
  };
}
