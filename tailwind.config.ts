import type { Config } from "tailwindcss";

// Brand tokens for the public site and every portal: one palette, one type scale.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { red: "#cc0000", "red-dark": "#aa0000", "red-on-dark": "#ff4d4d", black: "#0a0a0a", white: "#ffffff", grey: "#f5f5f5", "grey-dark": "#e0e0e0", "grey-mid": "#6b6b6b" },
      },
      fontFamily: {
        display: ["var(--font-bebas)", "sans-serif"],
        subheading: ["var(--font-barlow-condensed)", "sans-serif"],
        body: ["var(--font-barlow)", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
