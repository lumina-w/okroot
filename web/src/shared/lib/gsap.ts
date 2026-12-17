/* Central GSAP registration — import gsap/ScrollTrigger/useGSAP from here so
 * plugins register exactly once across the app. */
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP, ScrollTrigger);

export { gsap, ScrollTrigger, useGSAP };
