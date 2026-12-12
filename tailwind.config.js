/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        cream: '#FAF5EC',
        ink: '#1E293B',
        accent: '#EA580C',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      // Cảnh báo vượt ngưỡng: bật/tắt dứt khoát 0.8 s (~1.25 lần/s, dưới ngưỡng 3 lần/s gây co giật)
      keyframes: {
        'nhay-manh': { '0%, 49%': { opacity: '1' }, '50%, 100%': { opacity: '0.1' } },
        'nen-do': { '0%, 49%': { backgroundColor: '#DC2626' }, '50%, 100%': { backgroundColor: '#7F1D1D' } },
        'khung-do': {
          '0%, 49%': {
            borderColor: '#DC2626',
            boxShadow: '0 0 0 4px rgba(220,38,38,.9), 0 0 56px 18px rgba(220,38,38,.75), inset 0 0 60px 10px rgba(220,38,38,.45)',
          },
          '50%, 100%': { borderColor: '#FCA5A5', boxShadow: '0 0 0 0 rgba(220,38,38,0)' },
        },
      },
      animation: {
        'nhay-manh': 'nhay-manh 0.8s linear infinite',
        'nen-do': 'nen-do 0.8s linear infinite',
        'khung-do': 'khung-do 0.8s linear infinite',
      },
    },
  },
  plugins: [],
};
