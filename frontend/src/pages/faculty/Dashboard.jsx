import { BookOpen, Users } from 'lucide-react'
import DashboardCard from '../../components/DashboardCard'
import DataTable from '../../components/DataTable'
import PageHeader from '../../components/PageHeader'
import QuickActions from '../../components/QuickActions'
import ResourceState from '../../components/ResourceState'
import StatCard from '../../components/StatCard'
import AttendanceCountsChart from '../../components/charts/AttendanceCountsChart'
import ChartCard from '../../components/charts/ChartCard'
import { quickActionsFor } from '../../config/quickActions'
import useApiResource from '../../hooks/useApiResource'
import { EMPTY_VALUE, formatDate } from '../../utils/formatNumber'

export default function Dashboard() {
  const { data, loading, error, reload } = useApiResource('/faculty/me/dashboard')

  const courseById = {}
  for (const course of data?.assigned_courses ?? []) courseById[course.id] = course

  const courseLabel = (courseId) => {
    const course = courseById[courseId]
    return course ? `${course.code} - ${course.title}` : courseId
  }

  const count = (value) => <span className="tabular-nums">{value ?? EMPTY_VALUE}</span>
  const columns = [
    { key: 'course', header: 'Course', render: (row) => courseLabel(row.course_id) },
    { key: 'attendance_date', header: 'Date', render: (row) => formatDate(row.attendance_date) },
    { key: 'present_count', header: 'Present', render: (row) => count(row.present_count) },
    { key: 'absent_count', header: 'Absent', render: (row) => count(row.absent_count) },
    { key: 'leave_count', header: 'Leave', render: (row) => count(row.leave_count) },
  ]

  const recent = data?.recent_attendance ?? []
  const chartRows = recent.map((row) => ({
    label: courseById[row.course_id]?.code ?? String(row.course_id),
    present: Number(row.present_count) || 0,
    absent: Number(row.absent_count) || 0,
    leave: Number(row.leave_count) || 0,
  }))
  const chartSummary = chartRows
    .map((r) => `${r.label}: ${r.present} present, ${r.absent} absent, ${r.leave} on leave`)
    .join('; ')

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" />
      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="cards-table">
        {data && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <StatCard label="Assigned courses" value={data.assigned_courses.length} icon={BookOpen} />
              <StatCard label="Total enrolled students" value={data.total_enrolled_students} icon={Users} />
            </div>
            <QuickActions actions={quickActionsFor('faculty')} />
            {chartRows.length > 0 && (
              <ChartCard
                title="Recent attendance by course"
                data={chartRows}
                summary={`Recent attendance counts. ${chartSummary}.`}
                emptyTitle="attendance records"
              >
                <AttendanceCountsChart rows={chartRows} />
              </ChartCard>
            )}
            <DashboardCard title="Recent attendance">
              <DataTable
                columns={columns}
                data={recent.map((row) => ({ ...row, id: `${row.course_id}-${row.attendance_date}` }))}
                emptyMessage="No attendance recorded yet."
              />
            </DashboardCard>
          </>
        )}
      </ResourceState>
    </div>
  )
}
