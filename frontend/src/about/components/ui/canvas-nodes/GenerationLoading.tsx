import { useEffect, useRef, useState } from "react";
import { DotOrbit, MeshGradient } from "@paper-design/shaders-react";
import { T } from "./tokens";

/**
 * GenerationLoading — 节点生成态：Paper 着色器动态背景 + 循环 mask-reveal-up 进度文案。
 *
 * 1:1 移植自 miioo 的 src/components/canvas/CanvasGenerationLoading.jsx：
 *   - DotOrbit / MeshGradient 的每一个参数都原样照搬（含 frame 种子）
 *   - 文字动画沿用同一套 WAAPI 时序：入场 760ms（逐行 delay 90ms）、停留 1600ms、
 *     出场 520ms（逐行 delay 70ms）、间隙 35ms，缓动曲线也相同
 * 与原版唯一的差别：原版文案来自后端 SSE，这里改成在给定文案数组间循环切换。
 */

const layerStyle = {
  position: "absolute" as const,
  inset: 0,
  width: "100%",
  height: "100%",
};

/**
 * 默认循环进度文案（通用创作方向）。
 * 生成态时长 8s，单条文案一轮约 2.3s（760 入场 + 1600 停留 + 520 出场 + 35 间隙），
 * 8 秒刚好播到第 3 条，节奏完整不会被硬切。
 */
const DEFAULT_MESSAGES = [
  "正在理解你的描述…",
  "正在构思内容结构…",
  "正在生成文字…",
];

function ProgressMessage({
  messages,
  messageColor,
  reducedMotion,
}: {
  messages: string[];
  /** 文案颜色。节点卡里是 text-hint，Feature03 的生成卡按设计稿用品牌色。 */
  messageColor: string;
  reducedMotion: boolean;
}) {
  const elementRef = useRef<HTMLDivElement>(null);
  const messagesRef = useRef(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;
    if (reducedMotion || !element.animate) {
      element.textContent = messagesRef.current[0] ?? "";
      return;
    }

    let cancelled = false;
    let animations: Animation[] = [];
    let timer: number | undefined;
    let wake: (() => void) | undefined;

    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        wake = resolve;
        timer = window.setTimeout(resolve, ms);
      });

    const animate = async (spans: HTMLElement[], entering: boolean) => {
      animations = spans.map((span, index) =>
        span.animate(
          entering
            ? [
                { opacity: 0, transform: "translateY(30px)", filter: "blur(6px)" },
                { opacity: 1, transform: "translateY(0)", filter: "blur(0)" },
              ]
            : [
                { opacity: 1, transform: "translateY(0)", filter: "blur(0)" },
                { opacity: 0, transform: "translateY(-22px)", filter: "blur(6px)" },
              ],
          {
            duration: entering ? 760 : 520,
            delay: index * (entering ? 90 : 70),
            easing: entering
              ? "cubic-bezier(0.22, 1, 0.36, 1)"
              : "cubic-bezier(0.64, 0, 0.78, 0)",
            fill: "both",
          },
        ),
      );
      await Promise.all(animations.map((a) => a.finished));
      animations.forEach((a) => {
        a.commitStyles();
        a.cancel();
      });
    };

    const loop = async () => {
      let cursor = 0;
      while (!cancelled) {
        const list = messagesRef.current;
        const text = list[cursor % list.length] ?? "";
        cursor += 1;

        // 按 \n 分行，每行套一个 overflow:hidden 的 mask，行内 span 做位移+模糊。
        const spans = text.split("\n").map((line) => {
          const mask = document.createElement("div");
          mask.style.overflow = "hidden";
          const span = document.createElement("span");
          span.textContent = line || " ";
          span.style.display = "block";
          mask.append(span);
          return { mask, span };
        });
        element.replaceChildren(...spans.map(({ mask }) => mask));

        await animate(spans.map(({ span }) => span), true);
        if (cancelled) break;
        await wait(1600);
        if (cancelled) break;
        await animate(spans.map(({ span }) => span), false);
        if (cancelled) break;
        await wait(35);
      }
    };

    loop().catch(() => {
      if (!cancelled) element.textContent = messagesRef.current[0] ?? "";
    });

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      wake?.();
      animations.forEach((a) => a.cancel());
    };
  }, [reducedMotion]);

  return (
    <div
      style={{
        position: "relative",
        width: 196,
        maxWidth: "calc(100% - 24px)",
        maxHeight: "calc(100% - 24px)",
        overflow: "hidden",
        textAlign: "center",
        fontSize: T.fontHint,
        lineHeight: `${T.lineHint}px`,
        fontWeight: 400,
        color: messageColor,
        overflowWrap: "anywhere",
        whiteSpace: "pre-wrap",
      }}
    >
      {reducedMotion ? <span>{messages[0]}</span> : null}
      <div ref={elementRef} hidden={reducedMotion} aria-hidden="true" />
    </div>
  );
}

export function GenerationLoading({
  messages = DEFAULT_MESSAGES,
  messageColor = T.textHint,
}: {
  messages?: string[];
  messageColor?: string;
}) {
  const [reducedMotion, setReducedMotion] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return (
    <div
      role="status"
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        borderRadius: "inherit",
        isolation: "isolate",
        background: "#000000",
        pointerEvents: "none",
      }}
    >
      <DotOrbit
        scale={0.1}
        size={0.6}
        sizeRange={0.48}
        spreading={0.1}
        speed={reducedMotion ? 0 : 1}
        stepsPerColor={1}
        frame={9563964.609994078}
        colors={["#FFFFFF0A"]}
        colorBack="#00000000"
        style={{ ...layerStyle, backgroundColor: "#000000" }}
      />
      <MeshGradient
        speed={reducedMotion ? 0 : 2}
        scale={1.45}
        distortion={0.43}
        swirl={0.07}
        frame={17999729.999991026}
        colors={["#FFFFFF99", "#00000080", "#2DC3E1"]}
        style={{ ...layerStyle, mixBlendMode: "color-dodge" }}
      />
      <ProgressMessage
        messages={messages}
        messageColor={messageColor}
        reducedMotion={reducedMotion}
      />
    </div>
  );
}
