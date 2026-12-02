import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { formatAudioTime } from "./format-audio-time";
import { T } from "./tokens";

/**
 * AudioPlayback —— Feature03 音频卡（02 无台词 / 08 有台词）的「播放中」这一态。
 *
 * 设计稿给的静态帧就是播放中：时间 00:00:01/00:00:14、按钮亮着、前 10 根柱子已经
 * 变成品牌色。这里把它做成真的在播，四件事各有各的驱动方式：
 *
 *   - 播放进度（已播柱子 + 时间文字 + 台词的蓝色进度）：rAF 按共享时钟推进，14 秒一轮，
 *     到头硬切回 0。这三者都从同一个 elapsed 换算，因此天然同步；
 *   - 柱子跳动：纯 CSS 关键帧（index.css 的 cn-audio-bar），与进度无关，从头到尾都在跳；
 *   - 台词滚动：正文装不下时才启用（逐帧量溢出高度，见 AudioScript）；
 *   - 播放按钮：按下按钮的两种状态切（播放中是两根竖杆，见 CanvasCard 的 PlayCircle），
 *     展示位上的音频卡恒为播放中，所以这里不接管、也不接受点击。
 *
 * 进度为什么不用 React state：一张卡 52 根柱子，带子又复制两份、两个音频位，同屏最多
 * 4 张卡 208 根柱子；按帧 setState 就是每帧重算 208 个元素。这里改成「只在跨过柱子 /
 * 词元边界时，直接把这一两根的 background / color 写掉」，每秒不到 4 次写入。
 */

/** 演示音频时长。时间文字固定显示 /00:00:14，进度也按这个长度循环。 */
const AUDIO_DURATION_MS = 14_000;

/**
 * 波形柱数。52 根 × 2px 宽 + 51 × 2px 间隔 = 206px，正好等于卡片内宽
 * （240 - 2 边框 - 32 内边距），所以这一排柱子铺满且不溢出，与设计稿一致。
 */
const BARS = 52;

/** 未播的柱子：白 10%（设计稿原值）。 */
const BAR_IDLE = "rgba(255, 255, 255, 0.10)";

/** 柱子高度序列，照抄设计稿。这是基准高度，播放中每根柱子围绕它伸缩。 */
const WAVE_HEIGHTS = [
  5, 8, 5, 15, 5, 8, 8, 15, 8, 8,
  5, 5, 15, 8, 15, 5, 10, 8, 5, 15,
  10, 15, 8, 10, 8, 8, 5, 10, 15, 8,
  15, 5, 15, 10, 10, 15, 8, 8, 15, 5,
  15, 8, 8, 15, 15, 5, 8, 8, 15, 5,
  20, 8,
];

/**
 * 所有音频卡共用的起跑时刻。
 *
 * 起点不取「组件挂载时刻」：带子复制两份，展示位还会随滚动挂载 / 卸载
 * （VisibilityGate），各自从 0 起跑的话两张音频卡会各走各的 —— 而设计稿里它们显示的
 * 是同一时刻的 00:00:01。固定在模块求值时刻，之后任何时候挂上来的卡都落在同一相位上。
 */
const EPOCH = performance.now();

/** 本轮已过去的毫秒数（0 ~ AUDIO_DURATION_MS）。 */
function elapsed(now: number) {
  return (now - EPOCH) % AUDIO_DURATION_MS;
}

/**
 * 当前进度覆盖到的项数。柱子和台词共用这一个换算：两边都是 elapsed / 14s 的比例，
 * 所以台词的蓝色分界与下面波形的已播分界永远在同一进度上。
 */
function playedCount(now: number, total: number) {
  return Math.floor((elapsed(now) / AUDIO_DURATION_MS) * total);
}

const frac = (x: number) => x - Math.floor(x);

/**
 * 一根柱子自己的跳动节奏：时长 0.85~1.6s、起始相位错开，整排看着才是无序地跳而不是
 * 整体呼吸。系数取无理数（黄金比 0.618…、0.754…）是为了让相邻柱子落到明显不同的
 * 相位上。必须是纯函数 —— 同一份画布在带子里有两个实例，它们要算出完全一样的结果。
 */
function barAnimation(i: number) {
  const dur = 0.85 + frac(i * 0.6180339887) * 0.75;
  const delay = frac(i * 0.7548776662) * 1.6;
  return `cn-audio-bar ${dur.toFixed(2)}s ease-in-out ${(-delay).toFixed(2)}s infinite`;
}

/**
 * 首帧就按当前相位上色，不等第一次 rAF 回调：预览面板 / 后台标签页会把 rAF 节流到
 * 每秒一两次，光靠 effect 可能要一秒后才上色，那之前整排都是灰的。
 */
function useInitialState<T>(compute: () => T) {
  const [value] = useState(compute);
  return value;
}

export function AudioWaveform() {
  const rowRef = useRef<HTMLDivElement>(null);
  const initial = useInitialState(() => playedCount(performance.now(), BARS));

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const bars = Array.from(row.children) as HTMLElement[];
    // 已经染成品牌色的柱数。初值取上面渲染时用的那个，第一帧不会重复写一遍。
    let painted = initial;

    let raf = 0;
    const tick = (now: number) => {
      const played = playedCount(now, BARS);
      if (played !== painted) {
        if (played > painted) {
          for (let i = painted; i < played; i++) bars[i].style.background = T.brand;
        } else {
          // 14 秒到头绕回 0：整排先回到未播色，再从 0 补到当前进度。
          for (const b of bars) b.style.background = BAR_IDLE;
          for (let i = 0; i < played; i++) bars[i].style.background = T.brand;
        }
        painted = played;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [initial]);

  return (
    <div
      ref={rowRef}
      aria-hidden="true"
      style={{
        display: "flex",
        alignItems: "flex-end",
        gap: 2,
        width: "100%",
        height: 32,
        flexShrink: 0,
        overflow: "hidden",
      }}
    >
      {WAVE_HEIGHTS.map((h, i) => (
        <i
          key={i}
          className="cn-audio-bar"
          style={{
            display: "block",
            flex: "0 0 2px",
            width: 2,
            height: h,
            borderRadius: 4,
            background: i < initial ? T.brand : BAR_IDLE,
            animation: barAnimation(i),
          }}
        />
      ))}
    </div>
  );
}

/** 播放进度文字。格式与设计稿一致：已播时长 / 总时长。 */
export function AudioTime() {
  const ref = useRef<HTMLSpanElement>(null);
  const initial = useInitialState(() =>
    Math.floor(elapsed(performance.now()) / 1000),
  );
  const total = formatAudioTime(AUDIO_DURATION_MS / 1000);

  useEffect(() => {
    let shown = initial;
    let raf = 0;
    const tick = (now: number) => {
      const sec = Math.floor(elapsed(now) / 1000);
      if (sec !== shown && ref.current) {
        shown = sec;
        ref.current.textContent = `${formatAudioTime(sec)}/${total}`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [initial, total]);

  return (
    <span
      ref={ref}
      style={{
        color: T.textSecondary,
        fontSize: 12,
        lineHeight: "16px",
        letterSpacing: "0.24px",
        whiteSpace: "nowrap",
      }}
    >
      {`${formatAudioTime(initial)}/${total}`}
    </span>
  );
}

/* ── 台词：与波形同步的蓝色进度，正文装不下时缓慢循环下滚 ─────────────── */

/**
 * 台词排版（设计稿原值）。与 04 号「文本持续下滚」的正文同一套排版
 * （feature03-stage 的 bodyText），两处都是「剧本正文」。
 */
const SCRIPT_TEXT: CSSProperties = {
  color: T.textBody,
  fontSize: T.fontBody,
  lineHeight: "150%",
  whiteSpace: "pre-wrap",
  overflowWrap: "anywhere",
};

/**
 * 把台词切成「词元」：连续的拉丁字母 / 数字算一个词元（词中间不许断），中文、标点和
 * 空格各自一个。染色以词元为单位，所以分界总落在字与字之间，不会出现半个字母被染蓝。
 * 所有匹配按顺序拼回去与原文逐字一致（空格也是词元，不会被吃掉）。
 * 用 /s + /u 而不是 /[\s\S]/ 是为了按码点切，避免切在代理对中间。
 */
function tokenize(text: string) {
  return text.match(/[A-Za-z0-9]+|./gsu) ?? [];
}

/**
 * 进度条式台词：已播的字变品牌色，分界与下面波形同源（见 playedCount）。
 * 正文高于卡片给的这块地方时才滚动 —— 滚动量也挂在同一个进度上，14 秒从开头走到
 * 结尾，然后跟波形一起硬切回顶部；装得下就原地不动。
 */
export function AudioScript({ text }: { text: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const blockRef = useRef<HTMLDivElement>(null);
  const tokens = useMemo(() => tokenize(text), [text]);
  const initial = useInitialState(() =>
    playedCount(performance.now(), tokens.length),
  );

  useEffect(() => {
    const box = boxRef.current;
    const block = blockRef.current;
    if (!box || !block) return;
    const spans = Array.from(block.children) as HTMLElement[];

    // 溢出高度 = 正文高度 − 这块可视区高度，装得下就是 0（不滚）。
    // 用 ResizeObserver 而非只在挂载时量一次：字体换上来之后换行数会变。
    let overflow = 0;
    const measure = () => {
      overflow = Math.max(0, block.offsetHeight - box.clientHeight);
    };
    measure();

    let painted = initial;
    let scrolled = Number.NaN;
    const scrollTo = (now: number) => {
      if (overflow <= 0) return;
      const y = -(elapsed(now) / AUDIO_DURATION_MS) * overflow;
      if (Math.abs(y - scrolled) > 0.1) {
        block.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
        scrolled = y;
      }
    };
    // 首帧就落到当前进度上：预览面板 / 后台标签页的 rAF 会被节流，等回调可能要一秒。
    scrollTo(performance.now());

    const ro = new ResizeObserver(measure);
    ro.observe(block);

    let raf = 0;
    const tick = (now: number) => {
      const played = playedCount(now, spans.length);
      if (played !== painted) {
        if (played > painted) {
          for (let i = painted; i < played; i++) spans[i].style.color = T.brand;
        } else {
          // 14 秒到头绕回 0：整段先回到未播色，再从 0 补到当前进度。
          for (const s of spans) s.style.color = T.textBody;
          for (let i = 0; i < played; i++) spans[i].style.color = T.brand;
        }
        painted = played;
      }
      scrollTo(now);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [initial, tokens.length]);

  return (
    <div ref={boxRef} style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
      <div ref={blockRef} style={SCRIPT_TEXT}>
        {tokens.map((token, i) => (
          <span key={i} style={{ color: i < initial ? T.brand : T.textBody }}>
            {token}
          </span>
        ))}
      </div>
    </div>
  );
}
