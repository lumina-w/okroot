import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

import tokens from "#ui/tokens/tokens.json";

// tailwind-merge only knows Tailwind's default scale: without this, `text-body-md` reads as a
// color and `cn("text-fg", "text-body-md")` would drop one of them.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: Object.keys(tokens.font.style) }],
      "font-family": [{ font: Object.keys(tokens.font.family) }],
      shadow: [{ shadow: Object.keys(tokens.shadow) }],
      rounded: [{ rounded: Object.keys(tokens.radius) }],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
