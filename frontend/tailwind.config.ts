import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        cream: {
          50: "#FFFDF9",
          100: "#FAF7F2",
          200: "#F3EDE2",
        },
        indigoGenie: {
          900: "#241645",
          800: "#342060",
          700: "#462C7E",
          600: "#5B3DA0",
          100: "#EEE9F8",
        },
        coral: {
          500: "#FF6B35",
          600: "#E8541F",
          100: "#FFF0EA",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
