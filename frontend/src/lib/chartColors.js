import resolveConfig from 'tailwindcss/resolveConfig'
import tailwindConfig from '../../tailwind.config.js'

const { theme } = resolveConfig(tailwindConfig)

export const chartColors = {
  primary: theme.colors.primary[600],
  success: theme.colors.success[600],
  warning: theme.colors.warning[500],
  danger: theme.colors.danger[600],
  grid: theme.colors.neutral[200],
  axis: theme.colors.neutral[500],
}

export default chartColors
