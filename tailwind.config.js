/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Operators: light tints of their colors (#002060, #FF0000, #7030A0)
        ctga: '#B3BCCF',
        'ctga-soft': '#F0F2F5',
        cjmf: '#FFB3B3',
        'cjmf-soft': '#FFF0F0',
        cpab: '#D4C1E3',
        'cpab-soft': '#F6F3F9',
        sem: '#2F5597',
        abono: '#70AD47',
        'soft-green': '#E2EFDA',
        'soft-blue': '#B4C6E7',
        dif: '#FFFF00',
        'rv-cc': '#C00000',
        'rv-cc-soft': '#FBE0E0',
        'rv-cosac': '#6B7280',
        'rv-cosac-soft': '#E5E7EB',
        // Brand colors: Yape's from its website, Plin's from its icon
        yape: '#742384',
        'yape-soft': '#EFE1F2',
        plin: '#20A8B0',
        'plin-soft': '#DDF3F4',
        // Banks: light tints of their logo colors (#ED0722, #004481, #00A24F, #FF7800).
        // BCP takes its orange because its blue is almost the same as BBVA's
        scotiabank: '#FAB5BD',
        'scotiabank-soft': '#FEF1F3',
        bbva: '#A6BFD5',
        'bbva-soft': '#EFF4F8',
        interbank: '#B3E3CA',
        'interbank-soft': '#EFF9F4',
        bcp: '#FFD7B3',
        'bcp-soft': '#FFF6EF',
        // Retailers: light tints of the colors of their websites (#E00008, #0F1B4C, #DE680F, #A81B8D)
        fullcarga: '#F6B3B5',
        'fullcarga-soft': '#FDF0F0',
        niubiz: '#B0B5C6',
        'niubiz-soft': '#F1F2F5',
        cellpower: '#F5D2B7',
        'cellpower-soft': '#FDF6F1',
        tambo: '#E5BBDD',
        'tambo-soft': '#FAF1F8',
      },
    },
  },
  plugins: [],
};
