/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        paper: {
          DEFAULT: '#FAF8F4',
          elevated: '#F3EFE7',
          card: '#FFFFFF',
          hover: '#EFEAE0',
        },
        ink: {
          DEFAULT: '#1C1B19',
          secondary: '#45423C',
          muted: '#6B665E',
          subtle: '#9A948A',
        },
        border: {
          DEFAULT: '#E4DFD5',
          strong: '#CEC7B9',
        },
        accent: {
          DEFAULT: '#2B543F',
          hover: '#214231',
          soft: '#EBF2EE',
          border: '#C5D8CD',
        },
        danger: {
          DEFAULT: '#9E342B',
          hover: '#822921',
          soft: '#F9ECEA',
          border: '#E8C5C1',
        },
        warning: {
          DEFAULT: '#8C5A1E',
          soft: '#F8F0E3',
          border: '#E6D3B3',
        },
      },
      fontFamily: {
        serif: ['"Source Serif 4"', 'Georgia', 'serif'],
        sans: ['"Instrument Sans"', 'ui-sans-serif', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        sm: '4px',
        DEFAULT: '6px',
        md: '6px',
        lg: '8px',
      },
      transitionDuration: {
        DEFAULT: '150ms',
      },
    },
  },
  plugins: [],
};
