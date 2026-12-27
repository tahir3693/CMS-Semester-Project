import PageHeader from '../../components/PageHeader'
import DataTable from '../../components/DataTable'
import ResourceState from '../../components/ResourceState'
import Card from '../../components/ui/Card'
import useApiResource from '../../hooks/useApiResource'
import ChartCard from '../../components/charts/ChartCard'
import AttendanceChart from '../../components/charts/AttendanceChart'
import AttendanceSummary, { AttendanceMeter } from './AttendanceSummary'
import { summarizeSeries, toSeries } from '../../utils/chartData'
import { classesCanMiss, totalsFromCourses } from '../../utils/attendanceDisplay'

const columns = [
  {
    key: 'course',
    header: 'Course',
    render: (r) => <span className="break-words">{`${r.course_code} - ${r.course_title}`}</span>,
  },
  { key: 'present_count', header: 'Present', align: 'right' },
  { key: 'absent_count', header: 'Absent', align: 'right' },
  { key: 'leave_count', header: 'Leave', align: 'right' },
  { key: 'total_classes', header: 'Total classes', align: 'right' },
  {
    key: 'attendance_percentage',
    header: 'Attendance %',
    render: (r) => <AttendanceMeter value={r.attendance_percentage} label={`${r.course_code} attendance`} />,
  },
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
            <AttendanceSummary
              value={data.overall_attendance_percentage}
              missable={classesCanMiss(...Object.values(totalsFromCourses(data.courses)))}
            />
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
            <Card title="Course breakdown">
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
