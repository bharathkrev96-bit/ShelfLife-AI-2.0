/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        forest: {
          50: '#EEF5F0',
          100: '#D8E8DD',
          200: '#B3D1BF',
          300: '#84B39A',
          400: '#4F9073',
          500: '#2C7358',
          600: '#1B5C46',
          700: '#134838',
          800: '#0D362B',
          900: '#08261F',
          950: '#051913',
        },
        lime: {
          50: '#F7FCEB',
          100: '#EDF8D3',
          200: '#DBF1AA',
          300: '#C7E87C',
          400: '#B7E36B',
          500: '#9BD246',
          600: '#7CB22E',
        },
        canvas: '#F4F5EF',
        ink: '#13251E',
        muted: '#66746D',
        line: '#E3E7DF',
      },
      fontFamily: {
        display: ['"Manrope Variable"', 'Manrope', 'system-ui', 'sans-serif'],
        sans: ['"DM Sans Variable"', '"DM Sans"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(8,38,31,0.04), 0 8px 24px -12px rgba(8,38,31,0.12)',
        lift: '0 2px 4px rgba(8,38,31,0.05), 0 22px 50px -24px rgba(8,38,31,0.28)',
        glow: '0 0 0 1px rgba(183,227,107,0.25), 0 18px 50px -20px rgba(183,227,107,0.35)',
      },
      borderRadius: {
        xl2: '1.25rem',
      },
      keyframes: {
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        floaty: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-8px)' } },
      },
      animation: {
        floaty: 'floaty 6s ease-in-out infinite',
        shimmer: 'shimmer 1.6s infinite',
      },
    },
  },
  plugins: [],
};
