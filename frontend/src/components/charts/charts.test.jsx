import { describe, it, expect, vi } from 'vitest'
import { cloneElement } from 'react'
import { render, screen } from '@testing-library/react'
import resolveConfig from 'tailwindcss/resolveConfig'
import tailwindConfig from '../../../tailwind.config.js'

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
import chartColors from '../../lib/chartColors'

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

describe('chartColors', () => {
  it('equals values resolved from tailwind.config.js', () => {
    const { colors } = resolveConfig(tailwindConfig).theme
    expect(chartColors).toEqual({
      primary: colors.primary[600],
      success: colors.success[600],
      warning: colors.warning[500],
      danger: colors.danger[600],
      grid: colors.neutral[200],
      axis: colors.neutral[500],
    })
    expect(chartColors.primary).toBe(tailwindConfig.theme.extend.colors.primary[600])
  })
})
