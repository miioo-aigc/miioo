import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { cn } from "@about/lib/utils";

/**
 * Reveals its children (rise-in + fade — see `.sr` / `.sr-in` in index.css) once
 * the element scrolls into view. Replicates React Bits' AnimatedContent reveal
 * without a gsap dependency: a tiny IntersectionObserver toggles a class, the
 * animation itself is pure CSS.
 */
interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  /** Delay before the reveal starts, in ms (for staggering sequential items). */
  delayMs?: number;
  /**
   * How far up from the bottom of the viewport the element must scroll before it
   * reveals. Negative bottom margin means it reveals only after entering by that
   * much. Defaults to 15%.
   */
  rootMargin?: string;
  /**
   * true (default) — play once and stay. false — replay every time the element
   * scrolls back into view.
   */
  once?: boolean;
}

const DEFAULT_ROOT_MARGIN = "0px 0px -15% 0px";

interface UseInViewOptions {
  rootMargin?: string;
  /** true — stay revealed after the first entry. false — toggle with visibility. */
  once?: boolean;
}

/**
 * Returns a ref and whether the element is currently in view. With `once` (the
 * default) it stays true after the first entry and also resolves immediately if
 * the element is already scrolled past, so content is never left hidden.
 */
export function useInView<T extends HTMLElement = HTMLElement>({
  rootMargin = DEFAULT_ROOT_MARGIN,
  once = true,
}: UseInViewOptions = {}): [RefObject<T>, boolean] {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // No IntersectionObserver → just show the content (never leave it hidden).
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }

    if (once) {
      const io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            // reveal on entry, or immediately if it's already scrolled past
            if (entry.isIntersecting || entry.boundingClientRect.top <= (entry.rootBounds?.top ?? 0)) {
              setInView(true);
              io.disconnect();
              return;
            }
          }
        },
        { rootMargin },
      );
      io.observe(el);
      return () => io.disconnect();
    }

    // Replay mode (once: false): use DIRECTIONAL HYSTERESIS so the reveal never
    // flickers at a trigger line — not the bottom one, and crucially not the top
    // one at the sticky navbar.
    //   • SHOW — fires once the element has scrolled in past `rootMargin` (15%).
    //   • RE-ARM — fires ONLY when the element has fully left the viewport out the
    //     BOTTOM (i.e. the user scrolled back up above it). Leaving out the TOP —
    //     scrolling it up past the navbar — never resets it, so the top edge and the
    //     navbar line can never toggle the state back and forth.
    // Show-line and re-arm-line are far apart AND on opposite sides, so micro-scroll
    // jitter at either boundary can't flip the state.
    let shown = false;
    const show = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && !shown) {
            shown = true;
            setInView(true);
          }
        }
      },
      { rootMargin },
    );
    // Re-arm observer: isIntersecting === false fires when the element clears the
    // (unmargined) viewport out either edge; we only re-arm when it's the BOTTOM
    // edge — i.e. the element sits entirely below the viewport (its top is at or
    // past the viewport's bottom).
    const reset = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const belowViewport =
            !entry.isIntersecting &&
            entry.boundingClientRect.top >= (entry.rootBounds?.bottom ?? window.innerHeight);
          if (belowViewport && shown) {
            shown = false;
            setInView(false);
          }
        }
      },
      { rootMargin: "0px" },
    );
    show.observe(el);
    reset.observe(el);
    return () => {
      show.disconnect();
      reset.disconnect();
    };
  }, [rootMargin, once]);

  return [ref, inView];
}

export function ScrollReveal({ children, className, delayMs = 0, rootMargin, once = true }: ScrollRevealProps) {
  const [ref, shown] = useInView<HTMLDivElement>({ rootMargin, once });

  return (
    <div
      ref={ref}
      className={cn("sr", shown && "sr-in", className)}
      style={{ "--sr-delay": `${delayMs}ms` } as CSSProperties}
    >
      {children}
    </div>
  );
}
