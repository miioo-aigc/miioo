import { useEffect, useState } from "react";
import { useI18n } from "@about/i18n";
import { cn } from "@about/lib/utils";
import { AnimateText } from "@about/components/ui/animate-text";
import { ScrollReveal, useInView } from "@about/components/ui/scroll-reveal";

/**
 * Feature 04 — Module 05 — "一键配置API / 开启AI漫剧创作之旅".
 * Replicated from the Paper design (source of truth):
 *   https://app.paper.design/file/01KQYRKV5GAPKWF7X9K33912CS/p-E-1/2OX6-1  (Nov 18, 2026)
 *
 * Wide-screen layout (design artboard = 1920 wide, band 724 tall, full-bleed):
 *   - copy: absolute, centre at `(50% − 445px, 50%)` — two-line title + black CTA.
 *   - image: 1261×724, centre at `(50% + 425.5px, 50% + 48px)` — bleeds off the right and
 *     bottom, with a 48px gap at the top. The design does this via `translate(-50%,-50%)`;
 *     we bake it into the top-left instead (`left = 50% − 205px`, `top = 50% − 314px`) so
 *     it doesn't fight ScrollReveal's transform.
 * On hover the CTA's "浮光掠影" gleam sweeps across immediately and its shadow appears.
 * The reveal reuses Feature01's rhythm (AnimateText title gated on scroll, ScrollReveal).
 *
 * Paper sizing note (1 unit = 1px, see docs/paper-design-conventions.md): gap-24→gap-6,
 * gap-4→gap-1, leading-20→leading-5. Tokens: --color-text-inverse→slate-900;
 * --color-surface-base→black; --color-text-primary→white; --color-white-20→rgba(255,255,255,.2);
 * --color-shadow→rgba(0,0,0,.2).
 *
 * Mobile / small screens: STACKED (copy on top, imagery as a rounded block below) — the
 * absolute left/right composition only kicks in at `xl` (1280). Both elements are anchored
 * to the container's CENTRE (50% ± a fixed px), so their size and spacing never change;
 * narrowing the viewport just shrinks the side whitespace (past a point the image bleeds
 * off the right and the copy nears the left edge). No positional clamp — the design's
 * offsets are used verbatim, which is why the wide layout needs ≥ ~1330px (`xl` floor).
 */

// Images dropped in src/assets/feature04 are auto-detected (sorted) and cross-faded.
const IMAGE_MODULES = import.meta.glob("../../assets/feature04/*.{png,jpg,jpeg,webp,avif}", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;
const IMAGES: string[] = Object.keys(IMAGE_MODULES)
  .sort()
  .map((k) => IMAGE_MODULES[k]);

// The design's own reference image (Paper file asset). Shown until real images are
// dropped into `src/assets/feature04/`, so the build can be compared to the design.
const DESIGN_IMAGE =
  "https://app.paper.design/file-assets/01KQYRKV5GAPKWF7X9K33912CS/01M7Q021ZG9VCY11RDRBKZGT6Y.png";

const TITLE_STAGGER_MS = 80;

export function Feature04() {
  const { t } = useI18n();
  const [headingRef, headingInView] = useInView<HTMLDivElement>({ once: false });
  const [slide, setSlide] = useState(0);
  // Index of the image currently flying out to the right (null when idle).
  const [leaving, setLeaving] = useState<number | null>(null);

  // Every 2s: lift the current image + fade the next one up from the bottom,
  // then the old image flies out to the right (see .f4-img rules in index.css).
  useEffect(() => {
    if (IMAGES.length < 2) return;
    const id = setInterval(() => {
      setSlide((i) => {
        setLeaving(i);
        return (i + 1) % IMAGES.length;
      });
    }, 2000);
    return () => clearInterval(id);
  }, []);

  // Two-line title; keep the per-char stagger running across both lines.
  const lines = t("f4.title").split("\n");
  let charsBefore = 0;

  return (
    <section id="feature-04" className="relative overflow-hidden bg-white dark:bg-[#0d0d12] xl:h-[724px]">
      {/* Copy + CTA — centre at (50% − 445px, 50%) on wide screens. */}
      <div
        ref={headingRef}
        className="relative z-10 flex w-full flex-col items-start gap-6 px-6 pb-20 pt-16 md:flex-row md:items-end md:justify-between xl:absolute xl:left-[calc(50%_-_445px)] xl:top-1/2 xl:w-max xl:max-w-none xl:-translate-x-1/2 xl:-translate-y-1/2 xl:flex-col xl:items-start xl:justify-start xl:px-0 xl:py-0"
      >
        <h2 className="text-[36px] font-medium leading-[1.5] text-slate-900 dark:text-slate-100 md:text-[44px]">
          {lines.map((line, i) => {
            const delayMs = charsBefore * TITLE_STAGGER_MS;
            charsBefore += Array.from(line).length;
            return (
              <span key={i} className="block">
                <AnimateText
                  text={line}
                  play={headingInView}
                  durationMs={1200}
                  staggerMs={TITLE_STAGGER_MS}
                  delayMs={delayMs}
                />
              </span>
            );
          })}
        </h2>

        <ScrollReveal once={false}>
          <a
            href="/?login=1"
            className="group relative inline-flex h-12 w-[200px] items-center justify-center overflow-hidden rounded-[10px] bg-black text-white transition-[transform,box-shadow] duration-200 ease-out hover:shadow-[0_4px_16px_rgba(0,0,0,0.2)] active:scale-[0.97] dark:bg-white dark:text-slate-900 dark:hover:shadow-[0_4px_16px_rgba(0,0,0,0.6)]"
          >
            {/* 浮光掠影 — plays immediately on hover */}
            <span aria-hidden="true" className="btn-gleam pointer-events-none absolute inset-0" />
            <span className="relative inline-flex items-center gap-1 text-[16px] leading-5">
              {t("f4.cta")}
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0">
                <path
                  d="M6.333 3.667H12.333V9.667"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M3.849 12.151L12.333 3.667"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
          </a>
        </ScrollReveal>
      </div>

      {/* Imagery — stacked rounded block on mobile; on xl it's the design's 1261×724
          block whose centre sits at (50% + 425.5px, 50% + 48px). */}
      <ScrollReveal
        once={false}
        delayMs={160}
        className="relative z-0 mx-6 mb-16 h-[260px] sm:h-[380px] lg:h-[460px] xl:absolute xl:left-[calc(50%_-_205px)] xl:top-[calc(50%_-_314px)] xl:m-0 xl:h-[724px] xl:w-[1261px] xl:rounded-none"
      >
        {IMAGES.length > 0 ? (
          IMAGES.map((src, i) => (
            <img
              key={src}
              src={src}
              alt=""
              aria-hidden="true"
              onAnimationEnd={(e) => {
                // The leaving image runs two animations (move + fade); both end
                // together, so only clear on one of them to avoid double work.
                if (e.animationName === "fx-f4-exit-move" && i === leaving) {
                  setLeaving(null);
                }
              }}
              className={cn(
                "f4-img absolute inset-0 h-full w-full object-cover object-left-top xl:object-center",
                i === slide && "is-current",
                i === leaving && "is-leaving",
              )}
            />
          ))
        ) : (
          // Design's reference image, until real images are dropped in.
          <img
            src={DESIGN_IMAGE}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        )}
      </ScrollReveal>
    </section>
  );
}
