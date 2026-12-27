import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from 'recharts'
import { getChartColors } from '../../lib/chartColors'
import { useTheme } from '../../context/ThemeContext'
import useMediaQuery from '../../hooks/useMediaQuery'

const SERIES = [
  { key: 'present', name: 'Present', color: 'success' },
  { key: 'absent', name: 'Absent', color: 'danger' },
  { key: 'leave', name: 'Leave', color: 'warning' },
]

/** Grouped bars of present, absent and leave counts. `rows` is [{ label, present, absent, leave }]. */
export default function AttendanceCountsChart({ rows, ...chartProps }) {
  const { theme } = useTheme()
  const chartColors = getChartColors(theme)
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  return (
    <BarChart {...chartProps} data={rows} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
      <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />
      <XAxis dataKey="label" stroke={chartColors.axis} tick={{ fill: chartColors.axis, fontSize: 12 }} />
      <YAxis allowDecimals={false} stroke={chartColors.axis} tick={{ fill: chartColors.axis, fontSize: 12 }} />
      <Tooltip />
      <Legend />
      {SERIES.map((s) => (
        <Bar
          key={s.key}
          dataKey={s.key}
          name={s.name}
          fill={chartColors[s.color]}
          isAnimationActive={!reduceMotion}
          radius={[4, 4, 0, 0]}
        />
      ))}
    </BarChart>
  )
}
