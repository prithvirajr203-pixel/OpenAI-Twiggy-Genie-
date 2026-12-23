import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        cream: {
          50: "#FFFDF9",
          100: "#FAF7F2",
          200: "#EFE9DF",
          300: "#E3DACB",
        },
        charcoal: {
          900: "#1E1B18",
          800: "#2E2A26",
          700: "#4A443E",
          500: "#787067",
        },
        brand: {
          50: "#FFF4EE",
          100: "#FFE4D6",
          500: "#FF5722",
          600: "#EA4815",
          700: "#C9380C",
        },
      },
      fontFamily: {
        sans: ["var(--font-jakarta)", "Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
