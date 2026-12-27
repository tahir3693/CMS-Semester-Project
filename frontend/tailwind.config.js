import plugin from 'tailwindcss/plugin'

const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]

export const palette = {
  primary: {
    50: '#eef2ff', 100: '#e0e7ff', 200: '#c7d2fe', 300: '#a5b4fc',
    400: '#818cf8', 500: '#6366f1', 600: '#4f46e5', 700: '#4338ca',
    800: '#3730a3', 900: '#312e81',
  },
  neutral: {
    50: '#f8fafc', 100: '#f1f5f9', 200: '#e2e8f0', 300: '#cbd5e1',
    400: '#94a3b8', 500: '#64748b', 600: '#475569', 700: '#334155',
    800: '#1e293b', 900: '#0f172a',
  },
  success: {
    50: '#f0fdf4', 100: '#dcfce7', 500: '#22c55e', 600: '#16a34a',
    700: '#15803d', 800: '#166534', 900: '#14532d',
  },
  warning: {
    50: '#fffbeb', 100: '#fef3c7', 500: '#f59e0b', 600: '#d97706',
    700: '#b45309', 800: '#92400e', 900: '#78350f',
  },
  danger: {
    50: '#fef2f2', 100: '#fee2e2', 500: '#ef4444', 600: '#dc2626',
    700: '#b91c1c', 800: '#991b1b', 900: '#7f1d1d',
  },
  surface: '#ffffff',
  scrim: '#0f172a',
}

// Dark neutral is the light scale reversed (neutral-50 dark = neutral-900 light).
const darkNeutral = Object.fromEntries(
  STEPS.map((step, i) => [step, palette.neutral[STEPS[STEPS.length - 1 - i]]]),
)

export const darkPalette = {
  ...palette,
  neutral: darkNeutral,
  surface: darkNeutral[100],
}

function hexToTriplet(hex) {
  const h = hex.replace('#', '')
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(' ')
}

function variablesFor(set) {
  const vars = { '--c-surface': hexToTriplet(set.surface) }
  for (const step of STEPS) vars[`--c-neutral-${step}`] = hexToTriplet(set.neutral[step])
  return vars
}

const themeVariables = plugin(({ addBase }) => {
  addBase({
    ':root': variablesFor(palette),
    '.dark': { ...variablesFor(darkPalette), colorScheme: 'dark' },
  })
})

const variableColor = (name) => `rgb(var(${name}) / <alpha-value>)`

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      keyframes: {
        'toast-in': {
          from: { opacity: '0', transform: 'translateX(1rem)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
      },
      animation: { 'toast-in': 'toast-in 200ms ease-out' },
      colors: {
        primary: palette.primary,
        neutral: Object.fromEntries(STEPS.map((step) => [step, variableColor(`--c-neutral-${step}`)])),
        surface: variableColor('--c-surface'),
        scrim: palette.scrim,
        success: palette.success,
        warning: palette.warning,
        danger: palette.danger,
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(15 23 42 / 0.05), 0 1px 3px 0 rgb(15 23 42 / 0.08)',
        raised: '0 4px 6px -1px rgb(15 23 42 / 0.08), 0 2px 4px -2px rgb(15 23 42 / 0.06)',
      },
      transitionProperty: { drawer: 'transform, visibility' },
    },
  },
  plugins: [themeVariables],
}
