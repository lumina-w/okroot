// tailwind.config.ts
// Tailwind v4: theme tokens live in @theme {} inside globals.css.
// This file is kept for potential plugin configuration and explicit source hints.
import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
} satisfies Config;
