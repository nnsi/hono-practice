import type { Config } from "tailwindcss";
import sharedPreset from "../../packages/frontend-shared/tailwind-preset.json";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  // 灰色 (暖色寄りの stone 系) と影は全アプリ共通
  presets: [sharedPreset],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Outfit"',
          '"Zen Kaku Gothic New"',
          "system-ui",
          "-apple-system",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [],
} satisfies Config;
