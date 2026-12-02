// Soft Blur In — per-character fade + gentle blur + upward motion (Apple keynote hero-title reveal).
// Ported from the pixel-point/animate-text "soft-blur-in" spec. Dependency-free (WAAPI).
// Site-parity runtime: duration/stagger scaled by 0.72, vertical travel scaled by 0.58.

import { useEffect, useRef, type CSSProperties } from "react";

interface AnimateTextProps {
  /** The text to reveal. Changing it replays the reveal. */
  text: string;
  className?: string;
  style?: CSSProperties;
  /** Per-character enter duration (ms). Slowed from the spec's site-scaled 648ms so each glyph is clearly visible. */
  durationMs?: number;
  /** Delay between characters (ms). Widened from the spec's 18ms so the per-character reveal reads one glyph at a time. */
  staggerMs?: number;
  /** Upward travel before settling (px). */
  risePx?: number;
  /** Starting blur (px). */
  blurPx?: number;
  easing?: string;
  /** Extra delay before the first unit starts (ms). */
  delayMs?: number;
  /**
   * How to split the text into animated units.
   * "char" — per-character (Apple hero-title default; best for short headings).
   * "word" — per-word (spec recommendation for strings over ~40 chars, so the total stagger stays short).
   */
  splitBy?: "char" | "word";
  /**
   * When false, the reveal stays held at its start (hidden) until this becomes
   * true — lets a parent gate the animation on scroll. Default true (plays on mount).
   */
  play?: boolean;
}

const SIGNATURE_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

/** Split into visual units. "word" keeps whitespace as its own (non-animated) unit so spacing is preserved. */
function splitUnits(text: string, mode: "char" | "word"): { ch: string; animate: boolean }[] {
  if (mode === "word") {
    return (text.match(/(\S+|\s+)/g) ?? []).map((part) => ({ ch: part, animate: !/^\s+$/.test(part) }));
  }
  return Array.from(text).map((ch) => ({ ch, animate: true }));
}

export function AnimateText({
  text,
  className = "",
  style,
  durationMs = 900,
  staggerMs = 60,
  risePx = 14,
  blurPx = 12,
  easing = SIGNATURE_EASING,
  delayMs = 0,
  splitBy = "char",
  play = true,
}: AnimateTextProps) {
  const rootRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const units = Array.from(root.querySelectorAll<HTMLElement>("[data-unit]"));

    // Held hidden (reset to the start frame) until `play` flips true, so a parent can
    // gate the reveal on scroll — and replay it each time the element re-enters view.
    if (!play) {
      units.forEach((u) => {
        u.style.opacity = "0";
        u.style.filter = `blur(${blurPx}px)`;
        u.style.transform = `translate3d(0, ${risePx}px, 0)`;
      });
      return;
    }

    const canAnimate = typeof units[0]?.animate === "function";

    // Always play the reveal (per user preference), regardless of prefers-reduced-motion.
    // Only fall back to static text when the browser has no Web Animations support (otherwise it would stay blank).
    if (!canAnimate) {
      units.forEach((u) => {
        u.style.opacity = "1";
        u.style.filter = "blur(0px)";
        u.style.transform = "none";
      });
      return;
    }

    const animations: Animation[] = [];
    units.forEach((unit, i) => {
      // seed the from-frame so nothing flashes before the animation starts
      unit.style.opacity = "0";
      unit.style.filter = `blur(${blurPx}px)`;
      unit.style.transform = `translate3d(0, ${risePx}px, 0)`;

      const anim = unit.animate(
        [
          { opacity: 0, filter: `blur(${blurPx}px)`, transform: `translate3d(0, ${risePx}px, 0)` },
          { opacity: 1, filter: "blur(0px)", transform: "translate3d(0, 0, 0)" },
        ],
        {
          duration: durationMs,
          delay: delayMs + i * staggerMs,
          easing,
          fill: "forwards",
        },
      );
      animations.push(anim);
    });

    return () => {
      animations.forEach((a) => a.cancel());
    };
  }, [play, text, durationMs, staggerMs, risePx, blurPx, easing, delayMs, splitBy]);

  const units = splitUnits(text, splitBy);

  return (
    <span
      ref={rootRef}
      className={className}
      style={{ display: "inline-block", ...style }}
    >
      {/* Real text for copy/paste, SEO and screen readers; the animated units are decorative. */}
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {units.map((u, i) => {
          if (!u.animate) {
            // whitespace: render as-is, not animated, no data-unit so it never flashes/blurs
            return (
              <span key={i} style={{ whiteSpace: "pre" }}>
                {u.ch}
              </span>
            );
          }
          return (
            <span
              key={i}
              data-unit
              style={{
                display: "inline-block",
                whiteSpace: "pre",
                backfaceVisibility: "hidden",
                transformOrigin: "50% 55%",
                willChange: "transform, opacity, filter",
                opacity: 0,
              }}
            >
              {u.ch}
            </span>
          );
        })}
      </span>
    </span>
  );
}
