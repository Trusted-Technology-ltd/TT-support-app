import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#111111",
        paper: "#f5f5f5",
        card: "#ffffff",
        line: "#e6e6e6",
        mute: "#4d4d4d",
        // Brand magenta from trustedtechnology.co.uk (theme colour 18, #DB1D8E).
        // `dark` is for small text on white, where the pure magenta is too light.
        teal: {
          DEFAULT: "#DB1D8E",
          dark: "#8E125C",
          soft: "#F8E7F2",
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
        card: "0 1px 0 rgba(17, 17, 17, 0.06)",
      },
      borderRadius: {
        lg: "2px",
        xl: "2px",
        "2xl": "2px",
        "3xl": "2px",
      },
    },
  },
  plugins: [],
};

export default config;
