import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

// Brand tokens for the public site and every portal: one palette, one type scale.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  // hover styles only where a pointer can hover (design rules): no stuck hover on a phone
  future: { hoverOnlyWhenSupported: true },
  theme: {
    extend: {
      colors: {
        // red is the accent: a print shop store sets its own through --brand-accent (src/app/layout.tsx); Zillions keeps #cc0000
        brand: { red: "rgb(var(--brand-accent) / <alpha-value>)", "red-dark": "rgb(var(--brand-accent-dark) / <alpha-value>)", "red-on-dark": "rgb(var(--brand-accent-on-dark) / <alpha-value>)", black: "#0a0a0a", white: "#ffffff", grey: "#f5f5f5", "grey-dark": "#e0e0e0", "grey-mid": "#6b6b6b" },
      },
      fontFamily: {
        display: ["var(--font-bebas)", "sans-serif"],
        subheading: ["var(--font-barlow-condensed)", "sans-serif"],
        body: ["var(--font-barlow)", "sans-serif"],
      },
    },
  },
  // tight: a small phone, or any phone held sideways; short: sideways only
  plugins: [plugin(({ addVariant }) => { addVariant("tight", "@media (max-height: 600px)"); addVariant("short", "@media (max-height: 500px) and (orientation: landscape)"); })],
};
export default config;
