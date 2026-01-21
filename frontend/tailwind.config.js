/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Custom color palette for data visualization
        'nn-bg': '#0a0a0f',
        'nn-surface': '#12121a',
        'nn-surface-2': '#1a1a25',
        'nn-border': '#2a2a3a',
        'nn-text': '#e4e4eb',
        'nn-text-dim': '#8888a0',
        'nn-accent': '#6366f1',
        'nn-accent-2': '#8b5cf6',
        'nn-success': '#22c55e',
        'nn-warning': '#eab308',
        'nn-error': '#ef4444',
      },
      fontFamily: {
        'mono': ['JetBrains Mono', 'Consolas', 'Monaco', 'monospace'],
      },
    },
  },
  plugins: [],
}
