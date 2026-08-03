/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        fdc: {
          black:  '#070D05',
          dark:   '#0D1609',
          panel:  '#131E0F',
          border: '#2A3D1C',
          olive:  '#4A6320',
          green:  '#628030',
          lime:   '#7A9A3A',
          yellow: '#C4972A',
          amber:  '#E0B030',
          text:   '#D4C898',
          muted:  '#68785A',
          grid:   '#1A2614',
          red:    '#8B1A1A',
        },
      },
      fontFamily: {
        ui:        ['Chakra Petch', 'Noto Sans Thai', 'Tahoma', 'Arial', 'sans-serif'],
        th:        ['Chakra Petch', 'Noto Sans Thai', 'Tahoma', 'Arial', 'sans-serif'],
        en:        ['Chakra Petch', 'Noto Sans Thai', 'Tahoma', 'Arial', 'sans-serif'],
        condensed: ['Chakra Petch', 'Noto Sans Thai', 'Tahoma', 'Arial', 'sans-serif'],
        numeric:   ['Chakra Petch', 'Noto Sans Thai', 'Tahoma', 'Arial', 'sans-serif'],
        mono:      ['Chakra Petch', 'Noto Sans Thai', 'Tahoma', 'Arial', 'sans-serif'],
      },
      fontSize: {
        micro:       ['11px', { lineHeight: '1.15' }],
        label:       ['14px', { lineHeight: '1.25' }],
        detail:      ['15px', { lineHeight: '1.35' }],
        body:        ['16px', { lineHeight: '1.45' }],
        'panel-title': ['16px', { lineHeight: '1.15' }],
        value:       ['17px', { lineHeight: '1.25' }],
        h3:          ['18px', { lineHeight: '1.3' }],
        input:       ['18px', { lineHeight: '1.35' }],
        h2:          ['20px', { lineHeight: '1.25' }],
        h1:          ['24px', { lineHeight: '1.2' }],
        display:     ['28px', { lineHeight: '1.15' }],
        button:      ['16px', { lineHeight: '1.2' }],
      },
    },
  },
  plugins: [],
};
