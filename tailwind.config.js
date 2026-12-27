/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Bebas Neue"', 'Impact', 'sans-serif'],
        cinema: ['"Cinzel"', 'Georgia', 'serif'],
        telugu: ['"Noto Sans Telugu"', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
      colors: {
        theatre: {
          obsidian: '#0E0709',
          velvet: '#190C11',
          maroon: '#4C1020',
          crimson: '#7F1D2D',
          gold: '#F5C451',
          brass: '#C9962B',
        },
      },
      animation: {
        'card-slam': 'cardSlam 0.45s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'combo-pop': 'comboPop 0.55s cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'shake-no': 'shakeNo 0.42s ease-in-out',
        'marquee-pulse': 'marqueePulse 2.4s ease-in-out infinite',
        'float-slow': 'floatSlow 5.5s ease-in-out infinite',
        'banisa-flash': 'banisaFlash 0.9s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'confetti-fall': 'confettiFall 3.8s linear infinite',
      },
      keyframes: {
        cardSlam: {
          '0%': { transform: 'scale(1.38) translateY(-28px) rotate(-9deg)', opacity: '0' },
          '65%': { transform: 'scale(0.96) translateY(3px) rotate(1deg)', opacity: '1' },
          '100%': { transform: 'scale(1) translateY(0) rotate(0deg)', opacity: '1' },
        },
        comboPop: {
          '0%': { transform: 'translateY(16px) scale(0.86)', opacity: '0' },
          '30%': { transform: 'translateY(-3px) scale(1.04)', opacity: '1' },
          '100%': { transform: 'translateY(0) scale(1)', opacity: '1' },
        },
        shakeNo: {
          '0%, 100%': { transform: 'translateX(0)' },
          '18%': { transform: 'translateX(-8px) rotate(-1.5deg)' },
          '38%': { transform: 'translateX(8px) rotate(1.5deg)' },
          '58%': { transform: 'translateX(-5px) rotate(-0.8deg)' },
          '78%': { transform: 'translateX(5px) rotate(0.8deg)' },
        },
        marqueePulse: {
          '0%, 100%': { boxShadow: '0 0 18px rgba(245, 196, 81, 0.25), inset 0 0 12px rgba(245, 196, 81, 0.1)' },
          '50%': { boxShadow: '0 0 36px rgba(245, 196, 81, 0.55), inset 0 0 18px rgba(245, 196, 81, 0.25)' },
        },
        floatSlow: {
          '0%, 100%': { transform: 'translateY(0) rotate(var(--tw-rotate, 0deg))' },
          '50%': { transform: 'translateY(-8px) rotate(var(--tw-rotate, 0deg))' },
        },
        banisaFlash: {
          '0%': { transform: 'scale(0.6) rotate(-4deg)', opacity: '0' },
          '25%': { transform: 'scale(1.08) rotate(2deg)', opacity: '1' },
          '75%': { transform: 'scale(1) rotate(0deg)', opacity: '1' },
          '100%': { transform: 'scale(1.12)', opacity: '0' },
        },
        confettiFall: {
          '0%': { transform: 'translateY(-10vh) rotate(0deg)', opacity: '1' },
          '90%': { opacity: '1' },
          '100%': { transform: 'translateY(105vh) rotate(720deg)', opacity: '0' },
        },
      },
    },
  },
  plugins: [],
};
