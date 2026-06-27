/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    screens: {
      'sm': '640px',   // Large Phones / Portrait Tablets
      'md': '768px',   // Tablets (Triggers Desktop Navigation)
      'lg': '1024px',  // Laptops (Expands grids)
      'xl': '1280px',  // Desktop (Max density)
    },
    extend: {
      transitionDuration: {
        'instant': '100ms',
        'fast': '150ms',
        'base': '200ms',
        'slow': '300ms', // Enforces max 300ms rule
      },
      transitionTimingFunction: {
        'standard': 'cubic-bezier(0.2, 0.0, 0, 1.0)',
        'entrance': 'cubic-bezier(0.0, 0.0, 0.2, 1.0)',
        'exit': 'cubic-bezier(0.4, 0.0, 1.0, 1.0)',
      },
      animation: {
        'spinner': 'spin 1s linear infinite',
        'skeleton': 'pulse 1.5s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'page-enter': 'fade-in 150ms cubic-bezier(0.0, 0.0, 0.2, 1.0) forwards',
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0', transform: 'translateY(4px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        }
      },
      colors: {
        brand: { primary: 'var(--color-brand-primary)', accent: 'var(--color-brand-accent)' },
        surface: { base: 'var(--color-surface-base)', elevated: 'var(--color-surface-elevated)', overlay: 'var(--color-surface-overlay)', sunken: 'var(--color-surface-sunken)' },
        text: { primary: 'var(--color-text-primary)', secondary: 'var(--color-text-secondary)', tertiary: 'var(--color-text-tertiary)', inverse: 'var(--color-text-inverse)' },
        border: { default: 'var(--color-border-default)', subtle: 'var(--color-border-subtle)', strong: 'var(--color-border-strong)' },
        semantic: { success: 'var(--color-semantic-success)', warning: 'var(--color-semantic-warning)', error: 'var(--color-semantic-error)', info: 'var(--color-semantic-info)' }
      }
    },
  },
  plugins: [],
}
