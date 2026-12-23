import typography from "@tailwindcss/typography";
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
      animation: {
        "fade-in": "fadeIn 0.2s ease-out",
        "slide-up": "slideUp 0.3s cubic-bezier(0.16,1,0.3,1)",
        "scale-in": "scaleIn 0.2s cubic-bezier(0.16,1,0.3,1)",
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        slideUp: {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        scaleIn: {
          "0%": { opacity: "0", transform: "scale(0.95)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
      },
    },
  },
  plugins: [typography],
} satisfies Config;
