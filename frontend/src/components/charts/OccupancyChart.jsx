import { Cell, Legend, Pie, PieChart, Tooltip } from 'recharts'
import { getChartColors } from '../../lib/chartColors'
import { useTheme } from '../../context/ThemeContext'
import useMediaQuery from '../../hooks/useMediaQuery'

const SEGMENTS = [
  { key: 'occupied', name: 'Occupied', color: 'primary' },
  { key: 'available', name: 'Available', color: 'success' },
  { key: 'unavailable', name: 'Unavailable', color: 'warning' },
]

/** Donut chart for bed counts shaped { occupied, available, unavailable, total }. */
export default function OccupancyChart({ counts, ...chartProps }) {
  const { theme } = useTheme()
  const chartColors = getChartColors(theme)
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const data = SEGMENTS.map((s) => ({ ...s, value: Number(counts?.[s.key]) || 0 })).filter((s) => s.value > 0)
  return (
    <PieChart {...chartProps}>
      <Pie
        data={data}
        dataKey="value"
        nameKey="name"
        innerRadius="60%"
        outerRadius="85%"
        paddingAngle={2}
        stroke="none"
        isAnimationActive={!reduceMotion}
      >
        {data.map((s) => (
          <Cell key={s.key} fill={chartColors[s.color]} />
        ))}
      </Pie>
      <Tooltip />
      <Legend />
    </PieChart>
  )
}
