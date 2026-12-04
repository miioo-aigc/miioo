import { useI18n } from "@about/i18n";
import { AnimateText } from "@about/components/ui/animate-text";
import { useInView } from "@about/components/ui/scroll-reveal";
import { ScrollingGallery } from "@about/components/ui/scrolling-gallery";

/**
 * Feature 03 — Module 04 — "无限画布 / Infinite Canvas".
 *
 * Converted from Paper design (Nov 19, 2026):
 *   https://app.paper.design/file/01KQYRKV5GAPKWF7X9K33912CS/p-E-1/2P1Z-0
 *
 * Paper sizing note (1 unit = 1px, see docs/paper-design-conventions.md):
 *   - py-64 → py-16 (64px ÷ 4)
 *   - gap-44 → gap-11 (44px ÷ 4)
 *   - gap-12 → gap-3 (12px ÷ 4)
 *   - px-320 → px-80 (320px ÷ 4)
 *   - text-[60px] / leading-[72px] → as-is (already bracketed)
 *   - text-[18px] / leading-[22px] → as-is (already bracketed)
 *
 * Structure: centered heading block (title + subtitle), then a full-width
 * video area 614px tall. The heading reuses Feature01's reveal rhythm
 * (AnimateText gated on scroll).
 *
 * Background (Nov 24, 2026): only the scrolling band is dark — #090909 with a
 * dot pattern layer (12px-spaced white circles at 20% opacity). The band is
 * 720px tall and the gallery fills it edge to edge; the heading above keeps the
 * page's white background.
 *
 * The dots were a Paper Shaders <DotGrid> until Nov 25, 2026. It is a fully
 * static pattern — its fragment shader has no time input, so the library's
 * `speed` stays at its default 0 and it draws exactly one frame — yet it held
 * one of the page's few WebGL contexts, and the library never redraws after a
 * context loss, so it could vanish for good. It is now the pure-CSS
 * `.f3-dotgrid` layer (src/index.css), with the shader's parameters mapped 1:1.
 */

export function Feature03() {
  const { t } = useI18n();
  const [headingRef, headingInView] = useInView<HTMLDivElement>({ once: false });

  return (
    <section id="feature-03" className="flex w-full flex-col items-start gap-11 bg-white py-16 dark:bg-[#0d0d12]">
      {/* Heading — centered vertically stacked title + subtitle */}
      <div
        ref={headingRef}
        className="flex w-full flex-col items-center gap-3 px-6 md:px-20 xl:px-80"
      >
        <h2 className="w-full text-center text-[48px] font-bold leading-[1.2] text-slate-900 dark:text-slate-100 md:text-[60px] md:leading-[72px]">
          <AnimateText
            text={t("f3.title")}
            play={headingInView}
            durationMs={1200}
            staggerMs={80}
          />
        </h2>
        <p className="w-full text-center text-[16px] leading-[1.22] text-slate-900/80 dark:text-slate-300/90 md:text-[18px] md:leading-[22px]">
          <AnimateText
            text={t("f3.subtitle")}
            play={headingInView}
            splitBy="word"
            durationMs={900}
            staggerMs={60}
            risePx={10}
            blurPx={8}
            delayMs={650}
          />
        </p>
      </div>

      {/* 横向无限滚动画廊 —— 深色底 + 点阵背景，仅滚动区域，高 720px 居中。 */}
      <div className="relative isolate flex h-[720px] w-full items-center overflow-hidden bg-[#090909]">
        <div aria-hidden className="f3-dotgrid pointer-events-none absolute inset-0 z-0" />
        {/* 这一层必须显式占满宽度：它是 flex 项，不给 w-full 就会按内容（两条带子）
            撑开，里面的 .gallery-mask 再取 w-full 就变成按带子总宽算百分比，两侧淡出
            （6%/94%）从 40px 被放大到几百像素，整段可视区落在渐变里被压暗。 */}
        <div className="relative z-10 w-full">
          <ScrollingGallery />
        </div>
      </div>
    </section>
  );
}
