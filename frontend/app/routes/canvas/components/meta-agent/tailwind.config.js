/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        "primary-dark": "#321660",
        "primary-vibrant": "#8B37FF",
        "secondary-light": "#F3F3FF",
        "purple-light": "#8b5cf6",
        "accent-green": "#66F395",
        "accent-purple": "#B783FF",
        "text-primary": "#FFFFFF",
        "text-secondary": "#F3F3FF",
        "text-dark": "#321660",
        "bg-primary": "#FFFFFF",
        "bg-secondary": "#F8FAFC",
        "bg-light": "#F2F8FA",
        "border-light": "#E2E8F0",
        "border-medium": "#CBD5E1",
        "text-muted": "#64748B",
        "text-normal": "#334155",
      },
      backgroundImage: {
        "gradient-dark": "linear-gradient(135deg, #321660 0%, #24076F 100%)",
        "gradient-main": "linear-gradient(135deg, #482A7D 0%, #2A0B56 100%)",
      },
      // animation: {
      //   pulse: "pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite",
      //   spin: "spin 1s linear infinite",
      // },
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "Oxygen",
          "Ubuntu",
          "Cantarell",
          "Fira Sans",
          "Droid Sans",
          "Helvetica Neue",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [],
};
