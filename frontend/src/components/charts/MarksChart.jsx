import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from 'recharts'
import { getChartColors } from '../../lib/chartColors'
import { useTheme } from '../../context/ThemeContext'
import useMediaQuery from '../../hooks/useMediaQuery'
import { formatLabel } from '../../utils/formatLabel'
import { formatPercent } from '../../utils/formatNumber'

const SERIES_COLOR_KEYS = ['primary', 'success']

export default function MarksChart({ rows, labelKey, series, ...chartProps }) {
  const { theme } = useTheme()
  const chartColors = getChartColors(theme)
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const data = Array.isArray(rows) ? rows : []
  return (
    <BarChart {...chartProps} data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
      <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />
      <XAxis dataKey={labelKey} stroke={chartColors.axis} tick={{ fill: chartColors.axis, fontSize: 12 }} />
      <YAxis
        domain={[0, 100]}
        stroke={chartColors.axis}
        tick={{ fill: chartColors.axis, fontSize: 12 }}
        unit="%"
      />
      <Tooltip formatter={(value, name) => [formatPercent(value), formatLabel(name)]} />
      {series.length > 1 && <Legend formatter={(value) => formatLabel(value)} />}
      {series.map((s, index) => (
        <Bar
          key={s.key}
          dataKey={s.key}
          name={s.name}
          isAnimationActive={!reduceMotion}
          fill={chartColors[SERIES_COLOR_KEYS[index % SERIES_COLOR_KEYS.length]]}
          radius={[4, 4, 0, 0]}
        />
      ))}
    </BarChart>
  )
}

