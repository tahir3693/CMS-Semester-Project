import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from 'recharts'
import chartColors from '../../lib/chartColors'

const SERIES_COLOR_KEYS = ['primary', 'success']

export default function MarksChart({ rows, labelKey, series }) {
  const data = Array.isArray(rows) ? rows : []
  return (
    <BarChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
      <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />
      <XAxis dataKey={labelKey} stroke={chartColors.axis} tick={{ fill: chartColors.axis, fontSize: 12 }} />
      <YAxis
        domain={[0, 100]}
        stroke={chartColors.axis}
        tick={{ fill: chartColors.axis, fontSize: 12 }}
        unit="%"
      />
      <Tooltip />
      {series.length > 1 && <Legend />}
      {series.map((s, index) => (
        <Bar
          key={s.key}
          dataKey={s.key}
          name={s.name}
          fill={chartColors[SERIES_COLOR_KEYS[index % SERIES_COLOR_KEYS.length]]}
          radius={[4, 4, 0, 0]}
        />
      ))}
    </BarChart>
  )
}
