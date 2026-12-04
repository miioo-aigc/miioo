import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { WarpCarousel, WARP_CAROUSEL_CARDS, HERO_BASE_WIDTH, heroBoxHeight, type WarpCard } from "@about/components/ui/warp-carousel";
import { AnimateText } from "@about/components/ui/animate-text";
import { useI18n } from "@about/i18n";

const HERO_SCALE = 1.1;
/** At/above this viewport width the hero fills the first screen and the scroll snap is active. */
const HERO_FILL_WIDTH = 1280;

/** Hero videos in /public/videos/hero: each entry pairs the webm with the JPEG poster a browser shows when it cannot
 *  play the video (add more entries to add cards; a missing file falls back to the gradient placeholder).
 *  `no` is the card's copy key (hero.cardN.*) — a literal, not `i + 1`, so a missing/renamed key fails the build. */
const VIDEOS = [
  { no: "1", src: "/about/videos/hero/video-01.webm", poster: "/about/videos/hero/video-01.jpg" },
  { no: "2", src: "/about/videos/hero/video-02.webm", poster: "/about/videos/hero/video-02.jpg" },
  { no: "3", src: "/about/videos/hero/video-03.webm", poster: "/about/videos/hero/video-03.jpg" },
  { no: "4", src: "/about/videos/hero/video-04.webm", poster: "/about/videos/hero/video-04.jpg" },
  { no: "5", src: "/about/videos/hero/video-05.webm", poster: "/about/videos/hero/video-05.jpg" },
  { no: "6", src: "/about/videos/hero/video-06.webm", poster: "/about/videos/hero/video-06.jpg" },
  { no: "7", src: "/about/videos/hero/video-07.webm", poster: "/about/videos/hero/video-07.jpg" },
] as const;

/** Mesh gradient behind hero cards 5-7, which run past the four palettes in WARP_CAROUSEL_CARDS. Only visible for the
 *  moment before the video (or its poster) paints. */
const EXTRA_MESH: Pick<WarpCard, "mesh" | "glow" | "accent">[] = [
  {
    glow: "#8a5cf6",
    accent: "#c98cff",
    mesh: ["#0d0824", "#1b0f3a", "#2a1259", "#3d1a86", "#5a25b0", "#7b3ad6", "#a05cff", "#c98cff", "#e6c6ff"],
  },
  {
    glow: "#e8452f",
    accent: "#ff8a5c",
    mesh: ["#0d0203", "#1a0507", "#260407", "#4a0a12", "#6b0f18", "#9c1420", "#c81f2a", "#e8452f", "#ff7a45", "#ffc07a"],
  },
  {
    glow: "#86b74a",
    accent: "#e8d97f",
    mesh: ["#08200e", "#0b2b12", "#123f1b", "#155425", "#215f2b", "#2c7a34", "#3c8140", "#4f9c3e", "#86b74a", "#fff4c4"],
  },
];

/** The hero title is written as two phrases; on phones it is shown as one phrase per line, with the
 *  punctuation between them dropped, so no line is left holding a single orphan character. */
const TITLE_BREAK = /[，,、。.!！?？;；:：]/;
/** Per-character stagger of the title reveal — used to keep the second phrase's reveal following the first. */
const TITLE_STAGGER_MS = 60;

/** Split the title into the lines the phone layout shows. Breaks on the punctuation between phrases and drops
 *  it; a title written without punctuation breaks at the space nearest the middle instead. Returns null when
 *  there is no split point (a single unbroken CJK run), which leaves the title to wrap on its own. */
function titleLines(title: string): string[] | null {
  const phrases = title.split(TITLE_BREAK).map((s) => s.trim()).filter(Boolean);
  if (phrases.length >= 2) return [phrases[0], phrases.slice(1).join("")];
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const mid = Math.ceil(words.length / 2);
    return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
  }
  return null;
}

export function Hero() {
  const { t, lang } = useI18n();
  const sectionRef = useRef<HTMLElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const copyBoxRef = useRef<HTMLDivElement>(null);
  const titleGhostRef = useRef<HTMLSpanElement>(null);
  const [inset, setInset] = useState<number | undefined>(undefined);
  const [vw, setVw] = useState<number>(() => (typeof window !== "undefined" ? window.innerWidth : HERO_BASE_WIDTH));
  const [stackTitle, setStackTitle] = useState(false);

  const title = t("hero.title");
  const lines = stackTitle ? titleLines(title) : null;

  // >= 1280 keeps the "fill the first screen + scroll snap" behaviour; below it the hero height follows the
  // actual card height so there is never a big empty gap. (Card SIZE still freezes at HERO_BASE_WIDTH = 1920.)
  const fillScreen = vw >= HERO_FILL_WIDTH;

  useEffect(() => {
    const on = () => setVw(window.innerWidth);
    on();
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);

  // where the copy ends (px from the top of the hero): the cards are centred between this line and the bottom glow
  useLayoutEffect(() => {
    const sec = sectionRef.current;
    const copy = copyRef.current;
    if (!sec || !copy) return;
    const measure = () => setInset(Math.round(copy.getBoundingClientRect().bottom - sec.getBoundingClientRect().top));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(sec);
    ro.observe(copy);
    return () => ro.disconnect();
  }, [t, fillScreen]);

  // Whether the title needs the two-line phone layout is measured, not guessed from a breakpoint: a hidden
  // ghost sets the title out on one line at the current type size and it is compared with the width the copy
  // column actually has. Re-measures on resize and on language switch.
  useLayoutEffect(() => {
    const box = copyBoxRef.current;
    const ghost = titleGhostRef.current;
    if (!box || !ghost) return;
    const measure = () => {
      const cs = getComputedStyle(box);
      const avail = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      setStackTitle(avail > 0 && ghost.offsetWidth > avail);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, [title]);

  // Hero "整屏吸附" — locked, two-step. The hero never moves/rests half-visible:
  // at the hero↔next-section boundary the FIRST scroll is swallowed (page stays put)
  // and the SECOND snaps the hero fully out (or, scrolling up, fully back in). Only
  // the hero boundary is affected; everywhere else the page scrolls normally.
  useEffect(() => {
    const sec = sectionRef.current;
    if (!sec) return;
    if (!fillScreen) return; // snap only applies when the hero fills the viewport

    const EPS = 2;
    const TWO_STEPS = 200; // ≈ two mouse-wheel notches accumulate to a trigger
    const STEP_CAP = 120; // clamp how much a single event contributes
    const heroEnd = () => sec.getBoundingClientRect().bottom + window.scrollY;

    let acc = 0;
    let accDir: 1 | -1 = 1;
    let busy = false;

    const snap = (dir: 1 | -1) => {
      busy = true;
      acc = 0;
      window.scrollTo({ top: dir > 0 ? heroEnd() : 0, behavior: "smooth" });
      window.setTimeout(() => {
        busy = false;
      }, 700);
    };

    // Add one scroll step toward `dir`; snaps once the two-step threshold is met.
    const step = (dir: 1 | -1, mag: number) => {
      if (dir !== accDir) {
        accDir = dir;
        acc = 0;
      }
      acc += Math.min(mag, STEP_CAP);
      if (acc >= TWO_STEPS) snap(dir);
    };

    const atTop = () => window.scrollY <= EPS;
    const atEnd = () => Math.abs(window.scrollY - heroEnd()) <= EPS;

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return; // let pinch-zoom through
      if (busy) {
        e.preventDefault();
        return;
      }
      const dir: 1 | -1 = e.deltaY > 0 ? 1 : -1;
      const y = window.scrollY;
      const end = heroEnd();
      if (atTop() && dir > 0) {
        e.preventDefault();
        step(1, Math.abs(e.deltaY));
      } else if (atEnd() && dir < 0) {
        e.preventDefault();
        step(-1, Math.abs(e.deltaY));
      } else if (y > EPS && y < end - EPS) {
        // Shouldn't rest mid-way; commit straight to the scroll direction's end.
        e.preventDefault();
        snap(dir);
      } else {
        acc = 0; // free scrolling elsewhere on the page
      }
    };

    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement;
      if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return; // don't hijack form typing
      let dir: 1 | -1 | 0 = 0;
      if (e.key === "ArrowDown" || e.key === "PageDown" || e.key === " " || e.key === "Spacebar") dir = 1;
      else if (e.key === "ArrowUp" || e.key === "PageUp") dir = -1;
      if (dir === 0) return;
      if (busy) {
        e.preventDefault();
        return;
      }
      if (atTop() && dir > 0) {
        e.preventDefault();
        step(1, 120);
      } else if (atEnd() && dir < 0) {
        e.preventDefault();
        step(-1, 120);
      } else {
        acc = 0;
      }
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
    };
  }, [fillScreen]);

  const cards = useMemo<WarpCard[]>(
    () =>
      VIDEOS.map((clip, i) => ({
        // reuse the mesh gradient / glow of the original demo cards as the video placeholder
        ...(WARP_CAROUSEL_CARDS[i] ?? EXTRA_MESH[i - WARP_CAROUSEL_CARDS.length]),
        title: t(`hero.card${clip.no}.title`),
        footer: t(`hero.card${clip.no}.footer`),
        value: "",
        prompt: t(`hero.card${clip.no}.prompt`),
        video: clip.src,
        poster: clip.poster,
      })),
    [t],
  );

  // Medium/mobile: the section height follows the cards (copy + card area), so there is no large empty gap.
  // Large: fill the first screen (one viewport minus the 64px header).
  const sectionStyle: CSSProperties = fillScreen
    ? { height: "calc(100svh - 4rem)", minHeight: 560 }
    : inset !== undefined
      ? { height: Math.round(heroBoxHeight(vw, inset, HERO_SCALE)) }
      : { minHeight: 420 };

  return (
    <section ref={sectionRef} id="top" className="relative overflow-hidden bg-white dark:bg-[#0d0d12]" style={sectionStyle}>
      {/* The carousel is the hero background and fills the whole section.
          Layout rule: top = copy, cards below, glows pinned to the top and bottom edges. */}
      <div className="absolute inset-0">
        <WarpCarousel
          cards={cards}
          background="#0d0d12"
          align="hero"
          scale={HERO_SCALE}
          edgeGlow={false}
          topInset={inset}
          style={{ width: "100%", height: "100%", minHeight: 0, aspectRatio: "auto" }}
          ariaLabel="AIGC demo videos"
        />
      </div>
      {/* Copy: on large screens centred in the top third; otherwise anchored to the top so the cards sit right below it. */}
      <div
        ref={copyBoxRef}
        className={
          fillScreen
            ? "pointer-events-none absolute inset-x-0 top-0 z-10 flex h-1/3 flex-col items-center justify-center px-6 pt-4 text-center"
            : "pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col items-center px-6 pt-8 text-center md:pt-12"
        }
      >
        <div ref={copyRef} className="flex flex-col items-center">
          <h1 className="relative text-[40px] font-semibold tracking-tight text-slate-900 dark:text-slate-100 md:text-[64px] lg:text-[80px]">
            {/* Ghost — the title set out on one line at the current type size, only ever measured. */}
            <span ref={titleGhostRef} aria-hidden="true" className="invisible absolute left-0 top-0 whitespace-nowrap">
              {title}
            </span>
            {lines ? (
              lines.map((line, i) => (
                <span key={`${lang}-${i}`} className="block">
                  <AnimateText
                    text={line}
                    delayMs={lines.slice(0, i).reduce((n, l) => n + l.length, 0) * TITLE_STAGGER_MS}
                  />
                </span>
              ))
            ) : (
              <AnimateText key={lang} text={title} />
            )}
          </h1>
          {/* Tag spacing is a percentage of the screen width on phones and returns to
              the comp's gap-6 at `md`: fixed 24px both spreads the wrapped rows apart
              and keeps the three pills from ever sharing a line on a phone. */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-[clamp(8px,2.4vw,24px)] gap-y-[clamp(12px,3.2vw,24px)] md:gap-6">
            {(["hero.tag1", "hero.tag2", "hero.tag3"] as const).map((key, i) => (
              <span
                key={`${lang}-${key}`}
                className="whitespace-nowrap rounded-full bg-white px-3.5 py-1.5 text-sm text-slate-600 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.1)] backdrop-blur-sm dark:bg-[#0d0d12] dark:text-slate-300 dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)] md:text-base"
              >
                <AnimateText
                  key={lang}
                  text={t(key)}
                  splitBy="word"
                  durationMs={700}
                  staggerMs={45}
                  risePx={10}
                  blurPx={8}
                  delayMs={450 + i * 120}
                />
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
