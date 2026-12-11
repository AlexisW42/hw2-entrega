/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: '#0F1115',
          soft: '#2A2E37',
          muted: '#6B6F76',
        },
        paper: '#F5F2EA',
        surface: '#FFFFFF',
        line: '#E4DED2',
        accent: {
          DEFAULT: '#FF5A1F',
          soft: '#FFEDE4',
          ink: '#7A2506',
        },
        electric: {
          DEFAULT: '#2F4BFF',
          soft: '#E8ECFF',
        },
        success: {
          DEFAULT: '#1F9D57',
          soft: '#E3F6EC',
        },
        warning: {
          DEFAULT: '#C98A00',
          soft: '#FFF4D6',
        },
        danger: {
          DEFAULT: '#D92D20',
          soft: '#FEE7E5',
        },
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk Variable"', '"Space Grotesk"', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1.125rem',
        '3xl': '1.5rem',
      },
      boxShadow: {
        soft: '0 1px 2px rgba(16, 17, 21, 0.05), 0 10px 30px -14px rgba(16, 17, 21, 0.18)',
        lift: '0 2px 4px rgba(16, 17, 21, 0.06), 0 24px 48px -24px rgba(16, 17, 21, 0.28)',
        inset: 'inset 0 1px 0 rgba(255, 255, 255, 0.6)',
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(16px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'pulse-ring': {
          '0%': { boxShadow: '0 0 0 0 rgba(255, 90, 31, 0.4)' },
          '70%': { boxShadow: '0 0 0 10px rgba(255, 90, 31, 0)' },
          '100%': { boxShadow: '0 0 0 0 rgba(255, 90, 31, 0)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.25s ease-out both',
        'slide-up': 'slide-up 0.3s cubic-bezier(0.16, 1, 0.3, 1) both',
        'pulse-ring': 'pulse-ring 1.8s ease-out infinite',
      },
    },
  },
  plugins: [],
}
