/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        terminal: {
          bg: "#0b0e14",
          surface: "#131722",
          elevated: "#1e222d",
          border: "#2a2e39",
          accent: "#2962ff",
          up: "#089981",
          down: "#f23645",
          text: "#d1d4dc",
          muted: "#787b86",
        },
      },
      fontFamily: {
        sans: ["Segoe UI Variable", "Segoe UI", "Inter", "system-ui", "sans-serif"],
        mono: ["Segoe UI Variable", "Segoe UI", "Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
