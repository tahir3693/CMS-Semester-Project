import DashboardCard from '../../components/DashboardCard'
import DataTable from '../../components/DataTable'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import StatCard from '../../components/StatCard'
import useApiResource from '../../hooks/useApiResource'

export default function Dashboard() {
  const { data, loading, error, reload } = useApiResource('/faculty/me/dashboard')

  const courseById = {}
  for (const course of data?.assigned_courses ?? []) courseById[course.id] = course

  const columns = [
    {
      key: 'course',
      header: 'Course',
      render: (row) => {
        const course = courseById[row.course_id]
        return course ? `${course.code} - ${course.title}` : row.course_id
      },
    },
    { key: 'attendance_date', header: 'Date', render: (row) => row.attendance_date ?? '-' },
    { key: 'present_count', header: 'Present' },
    { key: 'absent_count', header: 'Absent' },
    { key: 'leave_count', header: 'Leave' },
  ]

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" />
      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="cards-table">
        {data && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <StatCard label="Assigned courses" value={data.assigned_courses.length} />
              <StatCard label="Total enrolled students" value={data.total_enrolled_students} />
            </div>
            <DashboardCard title="Recent attendance">
              <DataTable
                columns={columns}
                data={data.recent_attendance.map((row) => ({ ...row, id: row.course_id }))}
                emptyMessage="No attendance recorded yet."
              />
            </DashboardCard>
          </>
        )}
      </ResourceState>
    </div>
  )
}
