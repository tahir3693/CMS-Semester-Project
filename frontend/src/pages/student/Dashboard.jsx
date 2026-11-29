import DashboardCard from '../../components/DashboardCard'
import DataTable from '../../components/DataTable'
import ResourceState from '../../components/ResourceState'
import StatCard from '../../components/StatCard'
import useApiResource from '../../hooks/useApiResource'

const resultColumns = [
  { key: 'course_code', header: 'Course' },
  { key: 'course_title', header: 'Title' },
  { key: 'assessment_type', header: 'Assessment' },
  { key: 'score', header: 'Score', render: (r) => `${r.score} / ${r.max_score}` },
]

function formatPercent(value) {
  const n = Number(value)
  return `${Number.isFinite(n) ? n.toFixed(2) : '0.00'}%`
}

function HostelStatus({ application }) {
  if (!application) return <p className="text-sm text-gray-700">No application submitted</p>
  return (
    <div className="text-sm text-gray-700">
      <p>
        Status: <span className="font-medium capitalize">{application.status}</span>
      </p>
      {application.status === 'rejected' && application.rejection_reason && (
        <p className="mt-1 text-red-700">Reason: {application.rejection_reason}</p>
      )}
    </div>
  )
}

export default function Dashboard() {
  const { data, loading, error, reload } = useApiResource('/students/me/dashboard')

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-900">Student Dashboard</h2>
      <ResourceState loading={loading} error={error} onRetry={reload}>
        {data && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <DashboardCard title="Profile">
                <dl className="space-y-1 text-sm text-gray-700">
                  <div><dt className="inline text-gray-500">Name: </dt><dd className="inline">{data.profile.full_name}</dd></div>
                  <div><dt className="inline text-gray-500">Email: </dt><dd className="inline">{data.profile.email}</dd></div>
                  <div><dt className="inline text-gray-500">Roll number: </dt><dd className="inline">{data.profile.roll_number}</dd></div>
                  <div><dt className="inline text-gray-500">Program: </dt><dd className="inline">{data.profile.program}</dd></div>
                </dl>
              </DashboardCard>
              <StatCard label="Enrolled courses" value={data.enrolled_courses_count} />
              <StatCard label="Overall attendance" value={formatPercent(data.overall_attendance_percentage)} />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="sm:col-span-2">
                <DashboardCard title="Latest results">
                  <DataTable
                    columns={resultColumns}
                    data={data.latest_results}
                    emptyMessage="No published results yet."
                  />
                </DashboardCard>
              </div>
              <DashboardCard title="Hostel application">
                <HostelStatus application={data.hostel_application} />
              </DashboardCard>
            </div>

            <DashboardCard title="Latest announcements">
              {data.latest_announcements.length === 0 ? (
                <p className="text-sm text-gray-500">No announcements.</p>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {data.latest_announcements.map((a, i) => (
                    <li key={`${a.created_at}-${i}`} className="py-2">
                      <p className="font-medium text-gray-900">
                        {a.title}
                        {a.course_code && <span className="ml-2 text-xs text-gray-500">{a.course_code}</span>}
                      </p>
                      <p className="text-sm text-gray-700">{a.body}</p>
                      <p className="text-xs text-gray-500">{new Date(a.created_at).toLocaleString()}</p>
                    </li>
                  ))}
                </ul>
              )}
            </DashboardCard>
          </>
        )}
      </ResourceState>
    </div>
  )
}
