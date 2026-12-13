/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./App.tsx', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--canvas)',
        signal: 'var(--orb-primary)',
        overtone: 'var(--orb-secondary)',
      },
    },
  },
};
