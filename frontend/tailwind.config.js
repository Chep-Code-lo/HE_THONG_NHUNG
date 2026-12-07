/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        slate: {
          850: '#172033',
        },
        cyber: {
          900: '#070b12',
          850: '#0b111e',
          800: '#0f172a',
          700: '#1e293b',
          600: '#334155',
          border: '#1e293b',
          neonCyan: '#00f2fe',
          neonEmerald: '#10b981',
          neonAmber: '#f59e0b',
          neonRed: '#ef4444',
          neonPurple: '#a855f7'
        }
      },
      fontFamily: {
        sans: ['"Segoe UI"', 'Arial', 'sans-serif'],
        serif: ['"Segoe UI"', 'Arial', 'sans-serif'],
        mono: ['Consolas', 'monospace']
      }
    },
  },
  plugins: [],
}
