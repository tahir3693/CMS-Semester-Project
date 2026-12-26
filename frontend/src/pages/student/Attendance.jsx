import PageHeader from '../../components/PageHeader'
import DataTable from '../../components/DataTable'
import ResourceState from '../../components/ResourceState'
import StatCard from '../../components/StatCard'
import Card from '../../components/ui/Card'
import useApiResource from '../../hooks/useApiResource'
import ChartCard from '../../components/charts/ChartCard'
import AttendanceChart from '../../components/charts/AttendanceChart'
import { summarizeSeries, toSeries } from '../../utils/chartData'

function formatPercent(value) {
  const n = Number(value)
  return `${Number.isFinite(n) ? n.toFixed(2) : '0.00'}%`
}

const columns = [
  { key: 'course', header: 'Course', render: (r) => `${r.course_code} - ${r.course_title}` },
  { key: 'present_count', header: 'Present' },
  { key: 'absent_count', header: 'Absent' },
  { key: 'leave_count', header: 'Leave' },
  { key: 'total_classes', header: 'Total classes' },
  { key: 'attendance_percentage', header: 'Attendance %', render: (r) => formatPercent(r.attendance_percentage) },
]

export default function Attendance() {
  const { data, loading, error, reload } = useApiResource('/students/me/attendance')

  const chartRows = data
    ? toSeries(
        data.courses.map((c) => ({ ...c, attendance_percentage: Number(c.attendance_percentage) })),
        'course_code',
        'attendance_percentage',
      ).map((p) => ({ course_code: p.label, attendance_percentage: p.value }))
    : []

  return (
    <div className="space-y-6">
      <PageHeader title="Attendance" />
      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="cards-table">
        {data && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <StatCard label="Overall attendance" value={formatPercent(data.overall_attendance_percentage)} />
            </div>
            {chartRows.length > 0 && (
              <ChartCard
                title="Attendance by course"
                data={chartRows}
                summary={summarizeSeries(toSeries(chartRows, 'course_code', 'attendance_percentage'))}
                emptyTitle="attendance data"
              >
                <AttendanceChart rows={chartRows} labelKey="course_code" />
              </ChartCard>
            )}
            <Card title="Attendance by course">
              <DataTable
                columns={columns}
                data={data.courses.map((c) => ({ ...c, id: c.course_id }))}
                emptyMessage="You are not enrolled in any courses."
              />
            </Card>
          </>
        )}
      </ResourceState>
    </div>
  )
}
