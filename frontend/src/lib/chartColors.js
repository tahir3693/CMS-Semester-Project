import { palette, darkPalette } from '../../tailwind.config.js'

const PALETTES = { light: palette, dark: darkPalette }

/** Chart colors for a theme ('light' or 'dark'); unknown values fall back to light. */
export function getChartColors(theme = 'light') {
  const colors = PALETTES[theme] ?? palette
  return {
    primary: colors.primary[600],
    success: colors.success[600],
    warning: colors.warning[500],
    danger: colors.danger[600],
    grid: colors.neutral[200],
    axis: colors.neutral[500],
  }
}

export const chartColors = getChartColors('light')
export default chartColors
