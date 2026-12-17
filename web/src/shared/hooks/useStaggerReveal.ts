import { useRef } from "react";
import { gsap, useGSAP } from "@/shared/lib/gsap";

/**
 * Subtle staggered entrance for the direct children of the returned ref.
 *
 * Built for in-app (PWA) surfaces, so it honors OKroot's motion rules:
 * each tween stays ≤300ms, uses the brand ease, and is fully disabled
 * under `prefers-reduced-motion`. Re-runs when `deps` change.
 *
 *   const ref = useStaggerReveal<HTMLDivElement>([weekAnchor]);
 *   <div ref={ref}> …children… </div>
 */
export function useStaggerReveal<T extends HTMLElement>(deps: unknown[] = []) {
  const ref = useRef<T>(null);

  useGSAP(
    () => {
      const el = ref.current;
      if (!el || el.children.length === 0) return;

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(el.children, {
          y: 10,
          opacity: 0,
          duration: 0.24,
          ease: "power2.out",
          stagger: 0.04,
        });
      });
    },
    { scope: ref, dependencies: deps },
  );

  return ref;
}
