import { useRef, useState } from "react";
import { useI18n, type DictKey } from "@about/i18n";
import { cn } from "@about/lib/utils";
import { AnimateText } from "@about/components/ui/animate-text";
import { ScrollReveal, useInView } from "@about/components/ui/scroll-reveal";

/**
 * Feature 01 — Module 02 — "无订阅费用 / No subscription fees".
 * (Naming: the 2nd section on the page is `feature-01`; the file/component is
 * `Feature01`. The generic placeholder for the later sections is `Feature.tsx`.)
 *
 * Rebuilt from the Paper design:
 *   https://app.paper.design/file/01KQYRKV5GAPKWF7X9K33912CS/p-E-1/2OV8-1
 * Heading (title + subtitle) stacked and centered, followed by a bento of five
 * capability cards (one tall card + a 2×2 grid on large screens). Each card plays
 * a portfolio clip from `public/videos/feature01`, filled with `object-cover`
 * (centered, cropped, never stretched).
 *
 * Reveals replay every time the section scrolls back into view: the text uses the
 * hero's soft-blur-in effect (AnimateText), the cards rise in (ScrollReveal).
 */

interface Capability {
  titleKey: DictKey;
  descKey: DictKey;
  /** Portfolio clip for the card; falls back to a neutral placeholder. */
  video?: string;
  /** Grid placement (bento) classes for the wrapper. */
  span: string;
  /** Responsive height classes. */
  height: string;
}

const CAPABILITIES: Capability[] = [
  {
    titleKey: "pricing.card1.title",
    descKey: "pricing.card1.desc",
    video: "/about/videos/feature01/feature01-01.webm",
    span: "sm:col-span-2 lg:col-span-1 lg:row-span-2",
    height: "h-[260px] sm:h-[340px] lg:h-[496px]",
  },
  {
    titleKey: "pricing.card2.title",
    descKey: "pricing.card2.desc",
    video: "/about/videos/feature01/feature01-02.webm",
    span: "",
    height: "h-[200px] sm:h-[220px] lg:h-[240px]",
  },
  {
    titleKey: "pricing.card3.title",
    descKey: "pricing.card3.desc",
    video: "/about/videos/feature01/feature01-03.webm",
    span: "",
    height: "h-[200px] sm:h-[220px] lg:h-[240px]",
  },
  {
    titleKey: "pricing.card4.title",
    descKey: "pricing.card4.desc",
    video: "/about/videos/feature01/feature01-04.webm",
    span: "",
    height: "h-[200px] sm:h-[220px] lg:h-[240px]",
  },
  {
    titleKey: "pricing.card5.title",
    descKey: "pricing.card5.desc",
    video: "/about/videos/feature01/feature01-05.webm",
    span: "",
    height: "h-[200px] sm:h-[220px] lg:h-[240px]",
  },
];

/**
 * A single capability card. The description sits above the card's bottom edge,
 * so when it grows on hover it reveals the full text while the title rides up
 * with it. The height is animated across the whole transition by measuring the
 * description's real content height — a fixed `max-height` target would finish
 * the visible motion in a fraction of the duration.
 */
function CapabilityCard({
  title,
  desc,
  video,
  titleClassName,
}: {
  title: string;
  desc: string;
  video?: string;
  titleClassName?: string;
}) {
  const descRef = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);

  // Reveal the description on hover: measure its real height so the box animates
  // across the whole transition, and let the caption slide up as it appears.
  const expand = () => {
    setOpen(true);
    const el = descRef.current;
    if (el) el.style.maxHeight = `${el.scrollHeight}px`;
  };
  const collapse = () => {
    setOpen(false);
    const el = descRef.current;
    if (el) el.style.maxHeight = "";
  };

  return (
    <article
      className="relative h-full w-full overflow-hidden rounded-2xl border border-black/5 bg-slate-100 dark:border-white/10 dark:bg-[#15151c]"
      onMouseEnter={expand}
      onMouseLeave={collapse}
    >
      {video ? (
        // Fill the card without distortion — centered, cropped to the card's ratio.
        <video
          src={video}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-br from-slate-100 to-slate-200 dark:from-[#15151c] dark:to-[#1d1d26]" />
      )}
      {/* Bottom scrim + caption share one bottom-anchored block, so the black
          gradient mask tracks the caption's height exactly — it grows upward
          together with the text as the description expands. */}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black to-transparent">
        <div className="w-full px-5 pb-4 pt-6">
          <h3 className={cn("text-[20px] font-medium leading-6 text-white", titleClassName)}>{title}</h3>
          <p
            ref={descRef}
            className={cn(
              "mt-2 max-h-0 translate-y-1 overflow-hidden whitespace-pre-line text-[14px] leading-[1.5] text-white/80 opacity-0 transition-[max-height,opacity,transform] duration-300 ease-out",
              open && "translate-y-0 opacity-100"
            )}
          >
            {desc}
          </p>
        </div>
      </div>
    </article>
  );
}

export function Feature01() {
  const { t, lang } = useI18n();
  // Replay the heading reveal each time the heading re-enters view (once: false).
  const [headingRef, headingInView] = useInView<HTMLDivElement>({ once: false });

  return (
    <section id="feature-01" className="bg-white py-16 dark:bg-[#0d0d12] md:py-20 lg:pb-24 lg:pt-[140px]">
      <div className="mx-auto flex max-w-[1280px] flex-col items-center gap-11 px-6">
        {/* Heading — stacked vertically, all horizontally centered. */}
        <div ref={headingRef} className="flex w-full flex-col items-center gap-3 text-center">
          <h2 className="text-[32px] font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-100 md:text-[42px] lg:text-[52px] lg:leading-[62px]">
            {/* Hero's soft-blur-in text effect, slowed down and gated on scroll. */}
            <AnimateText text={t("pricing.title")} play={headingInView} durationMs={1200} staggerMs={80} />
          </h2>
          <p className="text-[14px] text-slate-900/80 dark:text-slate-300/90 md:text-[15px] md:leading-[22px]">
            <AnimateText
              text={t("pricing.subtitle")}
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

        {/* Capability bento — 1 tall card + a 2×2 grid on lg; 2 cols on sm; stacked on mobile. */}
        <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:grid-rows-2">
          {CAPABILITIES.map((c) => (
            <ScrollReveal key={c.titleKey} once={false} className={cn(c.span, c.height)}>
              <CapabilityCard
                title={t(c.titleKey)}
                desc={t(c.descKey)}
                video={c.video}
                // English titles get a larger, bolder treatment.
                titleClassName={lang === "en" ? "text-[24px] font-bold leading-7" : undefined}
              />
            </ScrollReveal>
          ))}
        </div>
      </div>
    </section>
  );
}
