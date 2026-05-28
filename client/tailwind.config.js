export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { 50: '#eef7ff', 100: '#d9edff', 500: '#2377ff', 600: '#155ee8', 900: '#0d2559' }
      },
      boxShadow: {
        soft: '0 18px 55px rgba(15, 23, 42, 0.12)'
      }
    }
  },
  plugins: []
};
