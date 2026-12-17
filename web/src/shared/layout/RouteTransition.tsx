import { useRef } from "react";
import { useLocation } from "react-router-dom";
import { gsap, useGSAP } from "@/shared/lib/gsap";

/**
 * Wraps the routed content and plays a soft entrance on every navigation
 * so screen changes never feel abrupt. Honors OKroot's motion rules:
 * one short tween (≤300ms), brand ease, disabled under reduced-motion.
 *
 * Crossfades opacity only — never `transform` — so it doesn't create a
 * containing block that would break the fixed header / bottom nav nested
 * inside it.
 */
export function RouteTransition({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          el,
          { opacity: 0 },
          { opacity: 1, duration: 0.28, ease: "power2.out" },
        );
      });
    },
    { dependencies: [pathname], scope: ref },
  );

  return (
    <div ref={ref} className="min-h-dvh">
      {children}
    </div>
  );
}
