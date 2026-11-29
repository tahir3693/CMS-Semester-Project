import DashboardCard from '../../components/DashboardCard'
import DataTable from '../../components/DataTable'
import ResourceState from '../../components/ResourceState'
import StatCard from '../../components/StatCard'
import useApiResource from '../../hooks/useApiResource'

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

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-900">Attendance</h2>
      <ResourceState loading={loading} error={error} onRetry={reload}>
        {data && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <StatCard label="Overall attendance" value={formatPercent(data.overall_attendance_percentage)} />
            </div>
            <DashboardCard title="Attendance by course">
              <DataTable
                columns={columns}
                data={data.courses.map((c) => ({ ...c, id: c.course_id }))}
                emptyMessage="You are not enrolled in any courses."
              />
            </DashboardCard>
          </>
        )}
      </ResourceState>
    </div>
  )
}
