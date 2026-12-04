import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useI18n, type DictKey } from "@about/i18n";
import { cn } from "@about/lib/utils";
import { AnimateText } from "@about/components/ui/animate-text";
import { ScrollReveal, useInView } from "@about/components/ui/scroll-reveal";

/**
 * Feature 02 — Module 03 — "AI漫剧工作流".
 * Replicated from the Paper design (source of truth):
 *   https://app.paper.design/file/01KQYRKV5GAPKWF7X9K33912CS/p-E-1/2OW5-1  (Nov 18, 2026)
 *
 * NOTE on sizing: Paper's exported Tailwind uses 1 unit = 1px (e.g. `py-8` = 8px,
 * `px-24` = 24px, `gap-20` = 20px). Those are translated here to the pixel-exact
 * standard-Tailwind classes so the pill row matches the comp 1:1:
 *   py-64→py-16(64px)  gap-32→gap-8(32px)  gap-12→gap-3(12px)
 *   gap-20→gap-5(20px)  gap-8→gap-2(8px)   py-8 px-24→py-2 px-6(8/24px)
 *
 * Paper token mapping (same as Feature01):
 *   --color-text-inverse            → slate-900
 *   --color-black-20 (×75% mix)     → rgba(0,0,0,0.15)  (the pill bar's inset ring)
 *   --color-black-60                → black/60          (the active pill's border)
 *   --color-white-100               → white
 *
 * The four tabs are clickable and switch the media below. Each tab maps 1:1 to a
 * demo video in `public/videos/feature02/` (feature02-01…04.webm); until a clip is
 * dropped in, the media area shows the design's grey `#DDDDDD` placeholder.
 */

interface Tab {
  labelKey: DictKey;
  video: string;
}

const TABS: Tab[] = [
  { labelKey: "f2.tab1", video: "/about/videos/feature02/feature02-01.webm" },
  { labelKey: "f2.tab2", video: "/about/videos/feature02/feature02-02.webm" },
  { labelKey: "f2.tab3", video: "/about/videos/feature02/feature02-03.webm" },
  { labelKey: "f2.tab4", video: "/about/videos/feature02/feature02-04.webm" },
];

export function Feature02() {
  const { t } = useI18n();
  const [active, setActive] = useState(0);
  // Replay the heading reveal each time it re-enters view (once: false) — same as Feature01.
  const [headingRef, headingInView] = useInView<HTMLDivElement>({ once: false });

  // The sliding outline: one ring that eases onto the active tab. Its left/width
  // are measured from the active button (tabs have different text widths).
  const barRef = useRef<HTMLDivElement>(null);
  const [ring, setRing] = useState({ left: 0, width: 0 });
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const measure = () => {
      const el = bar.querySelectorAll<HTMLButtonElement>('[role="tab"]')[active];
      if (!el) return;
      setRing({ left: el.offsetLeft, width: el.offsetWidth });
      // Labels too wide for the bar (the English ones on a phone) scroll horizontally; keep the
      // active tab in view. Only the bar's own scrollLeft moves — never the page.
      if (el.offsetLeft < bar.scrollLeft || el.offsetLeft + el.offsetWidth > bar.scrollLeft + bar.clientWidth) {
        bar.scrollLeft = el.offsetLeft + el.offsetWidth / 2 - bar.clientWidth / 2;
      }
    };
    measure();
    // Re-measure when the bar resizes (language switch changes the label widths).
    const ro = new ResizeObserver(measure);
    ro.observe(bar);
    return () => ro.disconnect();
  }, [active, t]);

  // Turn the spring transition on only after the first layout, so the ring doesn't
  // animate in from the origin on mount.
  useEffect(() => setReady(true), []);

  return (
    <section id="feature-02" className="bg-white py-16 dark:bg-[#0d0d12]">
      <div className="mx-auto flex max-w-[1280px] flex-col items-center gap-11 px-6">
        {/* Heading — same scroll-gated soft-blur-in reveal as Feature01. */}
        <div ref={headingRef} className="flex flex-col items-center gap-3 text-center">
          <h2 className="text-[32px] font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-100 md:text-[42px] lg:text-[52px] lg:leading-[62px]">
            <AnimateText text={t("f2.title")} play={headingInView} durationMs={1200} staggerMs={80} />
          </h2>
          <p className="text-[14px] text-slate-900/80 dark:text-slate-300/90 md:text-[15px] md:leading-[22px]">
            <AnimateText
              text={t("f2.subtitle")}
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

        {/* Pill row + media — same rise-in reveal as Feature01's cards. */}
        <ScrollReveal once={false} className="w-full">
          <div className="flex w-full flex-col items-center gap-6">
            {/* Segmented pill bar — a single outline eases onto the active tab.
                From `sm` up these are the comp's fixed metrics (pills py-8 px-24 =
                8/24px, gap-8 = 8px) and the bar hugs the labels (shrink-to-fit).
                The four labels don't fit a phone width at those metrics, so under
                `sm` the type and the horizontal metrics are a percentage of the
                screen width (clamped) and shrink together, which keeps the labels
                whole at any width. Percentages of the parent can't be used for the
                padding: they'd feed back into a shrink-to-fit width.
                On phones the bar instead spans the whole column — the very box the
                media card below it fills — and each tab grows to absorb its share of
                the surplus (`grow`), so the extra width lands in every pill's own
                left/right padding rather than in the gaps between them; the labels
                keep the small phone gap. max-w-full + overflow-x-auto is the hard
                ceiling: the bar is never wider than the card. It only engages on the
                English labels (`Smart subject extraction` etc. need ~590px), which
                don't fit a phone row at any readable size — there the tabs stay at
                their content width and the bar scrolls; they'd need shortening to
                fit. */}
            <div
              ref={barRef}
              role="tablist"
              aria-label={t("f2.title")}
              className="no-scrollbar relative flex w-full max-w-full items-center gap-[clamp(2px,0.7vw,8px)] overflow-x-auto rounded-full bg-white shadow-[inset_0_0_0_1px_rgba(0,0,0,0.15)] sm:w-auto sm:gap-2 dark:bg-[#15151c] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)]"
            >
              {/* Sliding outline: eases (ease-out, no overshoot) onto the active tab via
                  transform + width so it works for tabs of any width. */}
              <span
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute inset-y-0 left-0 rounded-full border border-black/60 dark:border-white/30",
                  ready && "transition-[transform,width] duration-300 ease-out",
                )}
                style={{ transform: `translateX(${ring.left}px)`, width: ring.width }}
              />
              {TABS.map((tab, i) => {
                const isActive = i === active;
                return (
                  <button
                    key={tab.labelKey}
                    role="tab"
                    type="button"
                    aria-selected={isActive}
                    onClick={() => setActive(i)}
                    className={cn(
                      "relative grow whitespace-nowrap rounded-full px-[clamp(4px,1.6vw,12px)] py-1.5 text-[clamp(11px,4vw,15px)] leading-[22px] transition-colors sm:grow-0 sm:px-6 sm:text-[15px]",
                      isActive ? "text-slate-900 dark:text-slate-100" : "text-slate-900/50 hover:text-slate-900/80 dark:text-slate-400 dark:hover:text-slate-200",
                    )}
                  >
                    {t(tab.labelKey)}
                  </button>
                );
              })}
            </div>

            {/* Media — one slot per tab; grey placeholder until the clip exists.
                Ratio 1280:554 from the design (media box = content width 1280 × 554).
                Width fills the container, height follows the ratio. */}
            <div className="aspect-[1280/554] w-full overflow-hidden rounded-3xl bg-[#DDDDDD] dark:bg-[#1d1d26]">
              <video
                key={TABS[active].video}
                src={TABS[active].video}
                autoPlay
                muted
                loop
                playsInline
                preload="metadata"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
