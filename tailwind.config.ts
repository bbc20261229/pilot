import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#effaf4",
          100: "#d9f2e3",
          600: "#21804e",
          700: "#19663e",
          900: "#123d2a"
        }
      }
    }
  },
  plugins: []
};

export default config;
