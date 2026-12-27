import { CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts'
import { getChartColors } from '../../lib/chartColors'
import { useTheme } from '../../context/ThemeContext'
import useMediaQuery from '../../hooks/useMediaQuery'
import { formatLabel } from '../../utils/formatLabel'
import { formatPercent } from '../../utils/formatNumber'

/** Line chart for items shaped { label, value, percentage }. */
export default function TrendChart({ data, name = 'Percentage', ...chartProps }) {
  const { theme } = useTheme()
  const chartColors = getChartColors(theme)
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const rows = Array.isArray(data) ? data : []
  return (
    <LineChart {...chartProps} data={rows} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
      <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />
      <XAxis dataKey="label" stroke={chartColors.axis} tick={{ fill: chartColors.axis, fontSize: 12 }} />
      <YAxis
        domain={[0, 100]}
        stroke={chartColors.axis}
        tick={{ fill: chartColors.axis, fontSize: 12 }}
        unit="%"
      />
      <Tooltip formatter={(value) => [`${value}%`, name]} />
      <Line
        type="monotone"
        dataKey="value"
        name={formatLabel(name)}
        stroke={chartColors.primary}
        strokeWidth={2}
        dot={{ r: 3, fill: chartColors.primary }}
        isAnimationActive={!reduceMotion}
      />
    </LineChart>
  )
}

