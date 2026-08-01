/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f9fbe8',
          100: '#f1f6c7',
          200: '#e5f096',
          300: '#d5e759',
          400: '#c5dc2d',
          500: '#adc811',
          600: '#869e06',
          700: '#657808',
          800: '#515e0c',
          900: '#44510f',
        },
      },
    },
  },
  plugins: [],
}
