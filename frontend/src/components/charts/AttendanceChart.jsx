import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { getChartColors } from '../../lib/chartColors'
import { useTheme } from '../../context/ThemeContext'
import useMediaQuery from '../../hooks/useMediaQuery'
import { formatPercent } from '../../utils/formatNumber'
import { ATTENDANCE_THRESHOLD, attendanceColorKey, toSeries } from '../../utils/chartData'

export default function AttendanceChart({ rows, labelKey, valueKey = 'attendance_percentage', ...chartProps }) {
  const { theme } = useTheme()
  const chartColors = getChartColors(theme)
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const data = toSeries(rows, labelKey, valueKey)
  return (
    <BarChart {...chartProps} data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
      <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />
      <XAxis dataKey="label" stroke={chartColors.axis} tick={{ fill: chartColors.axis, fontSize: 12 }} />
      <YAxis
        domain={[0, 100]}
        stroke={chartColors.axis}
        tick={{ fill: chartColors.axis, fontSize: 12 }}
        unit="%"
      />
      <Tooltip formatter={(value) => [`${value}%`, 'Attendance']} />
      <ReferenceLine
        y={ATTENDANCE_THRESHOLD}
        stroke={chartColors.axis}
        strokeDasharray="4 4"
        label={{ value: `${ATTENDANCE_THRESHOLD}%`, fill: chartColors.axis, fontSize: 12, position: 'right' }}
      />
      <Bar dataKey="value" name="Attendance" isAnimationActive={!reduceMotion} radius={[4, 4, 0, 0]}>
        {data.map((point) => (
          <Cell key={point.label} fill={chartColors[attendanceColorKey(point.value)]} />
        ))}
      </Bar>
    </BarChart>
  )
}

