/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          red: '#C62828',
          'red-dark': '#8E0000',
        },
        surface: {
          DEFAULT: '#FFFFFF',
          card: '#F5F5F5',
        },
        ink: {
          DEFAULT: '#212121',
          secondary: '#4A4A4A',
        },
        status: {
          success: '#2E7D32',
          warning: '#F9A825',
          danger: '#B71C1C',
          offline: '#EF6C00',
          info: '#1565C0',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Noto Sans Devanagari', 'Noto Sans Odia', 'system-ui', 'sans-serif'],
        en: ['Inter', 'system-ui', 'sans-serif'],
        hi: ['Noto Sans Devanagari', 'Inter', 'system-ui', 'sans-serif'],
        or: ['Noto Sans Odia', 'Inter', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        body: ['1.125rem', { lineHeight: '1.5' }],
        btn: ['1.25rem', { lineHeight: '1.4', fontWeight: '700' }],
        title: ['1.625rem', { lineHeight: '1.3', fontWeight: '700' }],
        helper: ['1rem', { lineHeight: '1.5' }],
      },
      minHeight: {
        btn: '56px',
        touch: '48px',
      },
      minWidth: {
        touch: '48px',
      },
      borderRadius: {
        btn: '12px',
      },
    },
  },
  plugins: [],
};
