/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#0B1120',
        sidebar: '#111827',
        card: '#172033',
        'card-hover': '#1E2942',
        accent: '#6366F1',
        cyan: '#06B6D4',
        profit: '#22C55E',
        loss: '#EF4444',
        warn: '#F59E0B',
        ink: '#F8FAFC',
        muted: '#94A3B8',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
    },
  },
  plugins: [],
};
