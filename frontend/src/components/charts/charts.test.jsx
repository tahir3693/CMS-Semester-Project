import { describe, it, expect, vi } from 'vitest'
import { cloneElement } from 'react'
import { render, screen } from '@testing-library/react'
import { palette, darkPalette } from '../../../tailwind.config.js'

vi.mock('recharts', async () => {
  const actual = await vi.importActual('recharts')
  return {
    ...actual,
    ResponsiveContainer: ({ children, height }) => (
      <div data-testid="responsive-container">
        {cloneElement(children, { width: 600, height: typeof height === 'number' ? height : 300 })}
      </div>
    ),
  }
})

import ChartCard from './ChartCard'
import AttendanceChart from './AttendanceChart'
import MarksChart from './MarksChart'
import TrendChart from './TrendChart'
import OccupancyChart from './OccupancyChart'
import chartColors, { getChartColors } from '../../lib/chartColors'

const attendanceRows = [
  { course: 'Algorithms', attendance_percentage: 82 },
  { course: 'Databases', attendance_percentage: 61 },
]
const marksRows = [
  { student: 'Ayesha', attendance: 90, marks: 72 },
  { student: 'Bilal', attendance: 60, marks: 48 },
]

describe('ChartCard', () => {
  it('shows the sr-only summary and uses ResponsiveContainer', () => {
    const summary = 'Algorithms: 82%, Databases: 61%.'
    render(
      <ChartCard title="Attendance" data={attendanceRows} summary={summary}>
        <AttendanceChart rows={attendanceRows} labelKey="course" />
      </ChartCard>,
    )
    const summaryEl = screen.getByText(summary)
    expect(summaryEl).toHaveClass('sr-only')
    expect(screen.getByTestId('responsive-container')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Attendance' })).toBeInTheDocument()
  })

  it('renders EmptyState for empty data', () => {
    render(
      <ChartCard title="Attendance" data={[]} summary="none" emptyTitle="attendance records">
        <AttendanceChart rows={[]} labelKey="course" />
      </ChartCard>,
    )
    expect(screen.getByText(/No attendance records yet/i)).toBeInTheDocument()
    expect(screen.queryByTestId('responsive-container')).toBeNull()
    expect(screen.queryByText('none')).toBeNull()
  })
})

describe('chart components', () => {
  it('renders AttendanceChart with sample rows', () => {
    const { container } = render(
      <ChartCard title="Attendance" data={attendanceRows} summary="s">
        <AttendanceChart rows={attendanceRows} labelKey="course" />
      </ChartCard>,
    )
    expect(container.querySelector('.recharts-wrapper')).not.toBeNull()
  })

  it('renders MarksChart with sample rows', () => {
    const series = [
      { key: 'attendance', name: 'Attendance %' },
      { key: 'marks', name: 'Marks %' },
    ]
    const { container } = render(
      <ChartCard title="Insights" data={marksRows} summary="s">
        <MarksChart rows={marksRows} labelKey="student" series={series} />
      </ChartCard>,
    )
    expect(container.querySelector('.recharts-wrapper')).not.toBeNull()
  })
})

describe('new chart components', () => {
  it('renders TrendChart for percentageTrend items', () => {
    const data = [
      { label: 'CS101', value: 80, percentage: 80 },
      { label: 'CS102', value: 65, percentage: 65 },
    ]
    const { container } = render(
      <ChartCard title="Percentage by course" data={data} summary="s">
        <TrendChart data={data} />
      </ChartCard>,
    )
    expect(container.querySelector('.recharts-wrapper')).not.toBeNull()
  })
  it('renders OccupancyChart for bed counts', () => {
    const counts = { occupied: 3, available: 5, unavailable: 1, total: 9 }
    const { container } = render(
      <ChartCard title="Bed occupancy" data={[counts]} summary="s">
        <OccupancyChart counts={counts} />
      </ChartCard>,
    )
    expect(container.querySelector('.recharts-wrapper')).not.toBeNull()
  })
})
describe('chartColors', () => {
  it('equals values read from the palette exported by tailwind.config.js', () => {
    expect(chartColors).toEqual({
      primary: palette.primary[600],
      success: palette.success[600],
      warning: palette.warning[500],
      danger: palette.danger[600],
      grid: palette.neutral[200],
      axis: palette.neutral[500],
    })
    expect(getChartColors('light')).toEqual(chartColors)
  })

  it('uses the dark palette neutrals for grid and axis in the dark theme', () => {
    const dark = getChartColors('dark')
    expect(dark.grid).toBe(darkPalette.neutral[200])
    expect(dark.axis).toBe(darkPalette.neutral[500])
    expect(dark.primary).toBe(palette.primary[600])
  })
})
