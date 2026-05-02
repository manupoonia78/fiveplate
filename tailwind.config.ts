import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#F8F7F4",
        surface: "#FFFFFF",
        ink: {
          DEFAULT: "#1C1C1A",
          muted: "#6B6A65",
          faint: "#9B9991",
        },
        line: "rgba(28, 28, 26, 0.06)",
        amber: {
          DEFAULT: "#BA7517",
          light: "#FAEEDA",
        },
        forest: {
          DEFAULT: "#0F6E56",
          light: "#E1F5EE",
        },
        terra: {
          DEFAULT: "#993C1D",
          light: "#FAECE7",
        },
      },
      fontFamily: {
        sans: ['"Inter"', "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto"],
        display: ['"Fraunces"', "ui-serif", "Georgia", "serif"],
      },
      boxShadow: {
        soft: "0 1px 2px rgba(28,28,26,0.04), 0 4px 16px rgba(28,28,26,0.04)",
      },
    },
  },
  plugins: [],
};
export default config;
