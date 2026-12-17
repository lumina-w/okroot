import { useRef } from "react";
import { useLocation } from "react-router-dom";
import { gsap, useGSAP } from "@/shared/lib/gsap";

/**
 * Slim violet progress bar pinned to the top of the app shell. Runs a
 * brief indeterminate sweep on every navigation to signal the page is
 * changing. Stays hidden entirely under `prefers-reduced-motion`.
 */
export function NavigationProgress() {
  const { pathname } = useLocation();
  const bar = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const el = bar.current;
      if (!el) return;

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.set(el, { scaleX: 0, opacity: 1, transformOrigin: "left center" });
        gsap
          .timeline()
          .to(el, { scaleX: 0.8, duration: 0.28, ease: "power2.out" })
          .to(el, { scaleX: 1, duration: 0.16, ease: "power1.in" })
          .to(el, { opacity: 0, duration: 0.15 }, "+=0.02");
      });
    },
    { dependencies: [pathname], scope: bar },
  );

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[60] mx-auto h-[2px] max-w-md">
      <div
        ref={bar}
        className="h-full w-full origin-left scale-x-0 bg-action opacity-0"
      />
    </div>
  );
}
