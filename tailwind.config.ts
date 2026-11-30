import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#1a1814",
        paper: "#f3efe6",
        card: "#fffcf7",
        line: "#e3dacb",
        mute: "#6d655b",
        teal: {
          DEFAULT: "#0e6b66",
          dark: "#084743",
          soft: "#e4f3f1",
        },
        amber: {
          DEFAULT: "#8a4e12",
          soft: "#f8ecd9",
        },
        rose: {
          DEFAULT: "#8c3330",
          soft: "#f8e6e3",
        },
        moss: {
          DEFAULT: "#2f6a38",
          soft: "#e5f2e6",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "ui-serif", "Georgia", "serif"],
      },
      boxShadow: {
        card: "0 1px 0 rgba(26, 24, 20, 0.04), 0 10px 30px rgba(26, 24, 20, 0.05)",
      },
    },
  },
  plugins: [],
};

export default config;
