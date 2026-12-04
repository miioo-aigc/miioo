import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { CanvasCard } from "./CanvasCard";
import { PulsePath } from "./ConnectionPulse";
import refCardigan from "@about/assets/feature03/ref-cardigan.webp";
import refGlasses from "@about/assets/feature03/ref-glasses.webp";
import refHandbag from "@about/assets/feature03/ref-handbag.webp";
import refResult from "@about/assets/feature03/ref-result.webp";
import refSneakers from "@about/assets/feature03/ref-sneakers.webp";
import refTrousers from "@about/assets/feature03/ref-trousers.webp";
import refTshirt from "@about/assets/feature03/ref-tshirt.webp";

/**
 * RefToImage —— Feature03 05 号位「多参考图生图」的演示动画。
 *
 * 设计稿给的是静态完成帧：6 张参考小图 + 6 条连线 + 右侧结果大图。这里把它演成一轮
 * 9 秒的循环，顺序就是「参考图从上到下依次浮现 → 各自把线连到结果卡 → 六条流光一起
 * 汇过去 → 结果卡生成 300ms → 结果图逐渐浮现 → 停一会儿 → 整块淡出、回到起点」。
 *
 * 时间轴（毫秒，一轮 9000）：
 *   0     归位（整块刚淡出完，什么都还没有）
 *   100   结果卡的空框淡入 480ms —— 先立画布，后面的连线才有去处
 *   300   第 1 张参考图浮现，之后每 260ms 一张；最后一张 1600 起、2120 浮完
 *   560   第 1 条线从参考图那端「连」过去（连续 420ms），之后每张图跟一条
 *   2700  六条流光同时出发、各跑 520ms —— 同时抵达 3220，就是「汇总」那一下
 *   3300  结果卡生成态 300ms（扫过一道光，见 index.css 的 cn-gen-sweep）
 *   3600  结果图浮现 700ms（复用 index.css 的 cn-media-in）
 *   8400  整块淡出 600ms，到 9000 正好归位
 *
 * 三点实现取舍：
 *   1. 整轮只由一个「步骤序号」驱动（useClusterStep），不是每帧 setState：时间轴上
 *      的关键点排序后编成 13 个步骤，rAF 只在跨过步骤边界时才触发渲染，一轮十来次；
 *      「浮现 / 连线 / 生成」这些过渡本身交给 CSS。
 *   2. 时钟起点用模块级 EPOCH 而不是各自的挂载时刻：带子里这份画布有两个副本，各走
 *      各的就会一左一右错开（和 AudioPlayback 同一个理由）。
 *   3. 淡出只做一层：外层容器一个 opacity 过渡把整块压黑，压到 0 的那一帧正好是一轮
 *      结束，此时内部元素才瞬间归位 —— 所以内部的 transition 只在「出现」时打开，
 *      隐藏时是 none，看不见的地方不做动画。
 */

/** 结果大卡（位置与尺寸照抄设计稿）。空框 → 生成态 → 结果图都在它里面演进。 */
const RESULT = { left: 402, top: 37, w: 285, h: 506, src: refResult };

/**
 * 6 张参考图，按设计稿的「从上到下」排（也就是浮现的顺序）。每张自带一条连线：
 * 设计稿把每条曲线的 viewBox 原点放在曲线自身周围（负坐标），再按 (left, top) 摆到
 * 簇内，于是曲线正好从这张参考图的右缘出发、落到结果卡的左缘上。
 * 配对是按起点坐标核过的 —— 例如第 2 条的起点 (162.5, 156.2) 正是开衫右缘中点。
 */
const REFS = [
  {
    frame: { left: 207, top: 0, w: 90, h: 90, src: refHandbag },
    trail: { left: 296, top: 38, w: 107, h: 210, viewBox: "-35 -54 107 210", d: "M-35.233 -48.762C18.695 -55.081 16.127 153.986 71.767 150.825" },
  },
  {
    frame: { left: 0, top: 70, w: 163, h: 162, src: refCardigan },
    trail: { left: 162, top: 154, w: 241, h: 89, viewBox: "-169 62 241 89", d: "M-169.53 52.223C-48.066 49.546 -53.85 138.154 71.47 136.812", transform: "translate(0 12)" },
  },
  {
    frame: { left: 169, top: 238, w: 86, h: 86, src: refTshirt },
    trail: { left: 221, top: 240, w: 182, h: 51, viewBox: "-110 151 182 51", d: "M-110.4 89.274C-18.672 87.74 -23.04 138.515 71.6 137.746", transform: "translate(0 290) scale(1 -1)" },
  },
  {
    frame: { left: 11, top: 330, w: 125, h: 126, src: refTrousers },
    trail: { left: 135, top: 238, w: 268, h: 160, viewBox: "-196 87.5 268 160", d: "M-196.589 47.193C-61.517 42.38 -67.949 201.674 71.411 199.261", transform: "translate(0 290) scale(1 -1)" },
  },
  {
    frame: { left: 161, top: 424, w: 98, h: 98, src: refGlasses },
    trail: { left: 259, top: 233, w: 144, h: 249, viewBox: "-72 145 144 249", d: "M-72.314 -97.789C0.262 -105.28 -3.194 142.614 71.686 138.863", transform: "translate(0 290) scale(1 -1)" },
  },
  {
    frame: { left: 215, top: 533, w: 84, h: 84, src: refSneakers },
    trail: { left: 298, top: 230, w: 106, h: 355, viewBox: "-33 145 106 355", d: "M-33.232 -201.143C20.192 -211.826 17.648 141.598 72.768 136.251", transform: "translate(0 290) scale(1 -1)" },
  },
];

/* ── 时间轴 ──────────────────────────────────────────────────────────── */

const CYCLE_MS = 9000;
const CARD_IN_AT = 100;
/** 参考图浮现的间隔：一张一张来，别挤在一起。 */
const THUMB_GAP = 260;
const THUMB_AT = (i: number) => 300 + i * THUMB_GAP;
/** 连线紧跟着自己的参考图走 —— 等它浮现到一半再连过去。 */
const TRAIL_AT = (i: number) => THUMB_AT(i) + THUMB_GAP;
const PULSE_AT = 2700;
/**
 * 六条流光都跑 520ms，而且同时出发 —— 长度不同，速度就按各自长度换算，
 * 于是六条同时抵达结果卡，那一下才是「汇总」。
 */
const PULSE_MS = 520;
const GENERATING_AT = 3300;
const RESULT_AT = 3600;
const FADE_OUT_AT = 8400;

/** 时间轴上的关键点（排序去重后就是一轮的步骤表）。 */
const STEP_TIMES = [
  0,
  CARD_IN_AT,
  ...REFS.map((_, i) => THUMB_AT(i)),
  ...REFS.map((_, i) => TRAIL_AT(i)),
  PULSE_AT,
  GENERATING_AT,
  RESULT_AT,
  FADE_OUT_AT,
].sort((a, b) => a - b);

/** 某个时刻对应第几步 —— 组件里所有的「到了没有」都拿它来比。 */
const STEP_INDEX = new Map(STEP_TIMES.map((ms, i) => [ms, i]));
const stepOf = (ms: number) => STEP_INDEX.get(ms) ?? 0;
const LAST_STEP = STEP_TIMES.length - 1;

/** 所有实例共用的起跑时刻（见文件头第 2 条）。 */
const EPOCH = performance.now();

/**
 * 系统开了「减弱动态效果」就直接停在设计稿那一帧：图、线、结果图都在，不演。
 * 这里必须问 JS，不能只写 CSS —— 结果图和生成态是条件渲染的，CSS 盖不出没挂载的节点。
 */
const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function stepAt(now: number) {
  const raw = now - EPOCH;
  const t = ((raw % CYCLE_MS) + CYCLE_MS) % CYCLE_MS;
  let i = 0;
  while (i + 1 < STEP_TIMES.length && t >= STEP_TIMES[i + 1]) i++;
  return { step: i, round: Math.floor(raw / CYCLE_MS) };
}

/**
 * 一轮只渲染十几次：rAF 每帧算一下「到第几步了」，只有步骤（或轮次）变了才 setState。
 * 流光那类逐帧动画由 PulsePath 自己用 WAAPI 跑，不经过 React。
 */
function useClusterStep() {
  const [state, setState] = useState(() =>
    REDUCED ? { step: LAST_STEP, round: 0 } : stepAt(performance.now()),
  );
  const lastRef = useRef(state);

  useEffect(() => {
    if (REDUCED) return;
    let raf = 0;
    const tick = (now: number) => {
      const next = stepAt(now);
      const last = lastRef.current;
      if (next.step !== last.step || next.round !== last.round) {
        lastRef.current = next;
        setState(next);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return state;
}

/** 媒体满铺层（与 feature03-stage 的 MediaLayer 同款，这里是画布内的局部实现）。 */
const COVER: CSSProperties = {
  position: "absolute",
  inset: 0,
  backgroundSize: "cover",
  backgroundPosition: "50%",
};

export function RefToImageShowcase() {
  const { step, round } = useClusterStep();
  const boxRef = useRef<HTMLDivElement>(null);
  const [lens, setLens] = useState<number[] | null>(null);

  /**
   * 量每条线的实际长度：底线「画出来」用它当 dash 长度，流光用它换算速度
   * （速度 = 长度 / PULSE_MS，所以六条同时长、同时到）。transform 不影响长度，
   * 量底线的 path 和 PulsePath 自己量的是一个值。
   */
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const paths = Array.from(
      box.querySelectorAll<SVGPathElement>("path[data-trail]"),
    );
    setLens(paths.map((p) => p.getTotalLength()));
  }, []);

  const at = stepOf;
  const shown = (ms: number) => step >= at(ms);

  const fading = shown(FADE_OUT_AT);
  const generating = step === at(GENERATING_AT);
  const playing = shown(PULSE_AT) && !REDUCED;
  const showResult = shown(RESULT_AT);

  return (
    <div
      ref={boxRef}
      style={{
        position: "relative",
        width: 687,
        height: 617,
        // 整块淡出（见文件头第 3 条）：压到 0 的那一帧正好一轮结束，内部随即归位。
        opacity: fading ? 0 : 1,
        transition: fading ? "opacity 600ms linear" : "none",
      }}
    >
      {REFS.map((r, i) => {
        const drawn = shown(TRAIL_AT(i));
        const len = lens?.[i];
        const t = r.trail;
        return (
          <svg
            key={t.d}
            width={t.w}
            height={t.h}
            viewBox={t.viewBox}
            aria-hidden="true"
            style={{
              position: "absolute",
              left: t.left,
              top: t.top,
              // 流光的 blur 光晕会探出 viewBox 几像素，别被 svg 裁掉。
              overflow: "visible",
              pointerEvents: "none",
            }}
          >
            {/* 底线：从参考图那端一路「连」到结果卡（dash 长度 = 线长，偏移走到 0）。 */}
            <path
              data-trail=""
              d={t.d}
              transform={t.transform}
              fill="none"
              stroke="rgba(255, 255, 255, 0.30)"
              style={{
                strokeDasharray: len,
                strokeDashoffset: drawn ? 0 : len,
                opacity: drawn ? 1 : 0,
                transition: drawn ? "stroke-dashoffset 420ms linear" : "none",
              }}
            />
            {/* 流光：沿同一条线奔向结果卡（FlowCard 那套 PulsePath，方向就是 path 的方向）。 */}
            <g transform={t.transform}>
              <PulsePath
                d={t.d}
                speed={len ? len / PULSE_MS : 0}
                play={playing}
                playKey={round}
              />
            </g>
          </svg>
        );
      })}

      {/* 参考图：从上到下依次浮现。隐藏时关掉过渡 —— 归位那一帧要瞬间消失。 */}
      {REFS.map((r, i) => {
        const visible = shown(THUMB_AT(i));
        const f = r.frame;
        return (
          <CanvasCard
            key={f.src}
            width={f.w}
            height={f.h}
            style={{
              position: "absolute",
              left: f.left,
              top: f.top,
              backgroundImage: `url(${f.src})`,
              backgroundSize: "cover",
              backgroundPosition: "50%",
              opacity: visible ? 1 : 0,
              transform: visible ? "none" : "translateY(10px)",
              transition: visible
                ? "opacity 520ms ease-out, transform 520ms ease-out"
                : "none",
            }}
          />
        );
      })}

      {/* 结果大卡：先立空框 → 生成 300ms（扫光）→ 结果图浮现。 */}
      <CanvasCard
        width={RESULT.w}
        height={RESULT.h}
        style={{
          position: "absolute",
          left: RESULT.left,
          top: RESULT.top,
          opacity: shown(CARD_IN_AT) ? 1 : 0,
          transition: shown(CARD_IN_AT) ? "opacity 480ms ease-out" : "none",
        }}
      >
        {generating && <div className="cn-gen-sweep" aria-hidden="true" />}
        {showResult && (
          <div
            aria-hidden="true"
            className="cn-result-in"
            style={{ ...COVER, backgroundImage: `url(${RESULT.src})` }}
          />
        )}
      </CanvasCard>
    </div>
  );
}
