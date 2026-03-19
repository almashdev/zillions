import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./emails/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          red: "#cc0000",
          "red-dark": "#aa0000",
          black: "#0a0a0a",
          white: "#ffffff",
          grey: "#f5f5f5",
          "grey-dark": "#e0e0e0",
          "grey-mid": "#888888",
        },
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
