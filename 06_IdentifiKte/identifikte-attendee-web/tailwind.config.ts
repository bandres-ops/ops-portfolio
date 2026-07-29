import type { Config } from "tailwindcss";
import { colors } from "./src/tokens/colors";
import { typography } from "./src/tokens/typography";
import { spacing } from "./src/tokens/spacing";
import { radius } from "./src/tokens/radius";
import { opacity } from "./src/tokens/opacity";
import { zIndex } from "./src/tokens/zIndex";
import { shadows } from "./src/tokens/shadows";

export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors,
      fontFamily: typography.fontFamily,
      fontSize: typography.fontSize,
      fontWeight: typography.fontWeight,
      letterSpacing: typography.letterSpacing,
      spacing,
      borderRadius: radius,
      opacity,
      zIndex,
      boxShadow: shadows,
      // Keeping the previous motion/animation variables from our design system
      transitionDuration: {
        "instant": "var(--duration-instant)",
        "fast": "var(--duration-fast)",
        "base": "var(--duration-base)",
        "slow": "var(--duration-slow)",
        "slower": "var(--duration-slower)",
      },
      transitionTimingFunction: {
        "standard": "var(--ease-standard)",
        "entrance": "var(--ease-entrance)",
        "exit": "var(--ease-exit)",
        "emphasis": "var(--ease-emphasis)",
      },
      animation: {
        "skeleton": "skeleton 1s var(--ease-standard) infinite alternate",
        "spinner": "spinner 1s linear infinite",
        "shake": "shake var(--duration-slow) var(--ease-standard) 1",
      },
      keyframes: {
        skeleton: {
          "0%": { opacity: "0.5" },
          "100%": { opacity: "1" },
        },
        spinner: {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
        shake: {
          "0%, 100%": { transform: "translateX(0)" },
          "25%": { transform: "translateX(-6px)" },
          "75%": { transform: "translateX(6px)" },
        }
      }
    }
  },
  plugins: [],
} satisfies Config;
