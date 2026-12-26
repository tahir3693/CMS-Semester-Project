import DashboardCard from '../../components/DashboardCard'
import DataTable from '../../components/DataTable'
import ResourceState from '../../components/ResourceState'
import PageHeader from '../../components/PageHeader'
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
  if (!application) return <p className="text-sm text-neutral-700">No application submitted</p>
  return (
    <div className="text-sm text-neutral-700">
      <p>
        Status: <span className="font-medium capitalize">{application.status}</span>
      </p>
      {application.status === 'rejected' && application.rejection_reason && (
        <p className="mt-1 text-danger-700">Reason: {application.rejection_reason}</p>
      )}
    </div>
  )
}

export default function Dashboard() {
  const { data, loading, error, reload } = useApiResource('/students/me/dashboard')

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description="Student Dashboard" />
      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="cards-table">
        {data && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <DashboardCard title="Profile">
                <dl className="space-y-1 text-sm text-neutral-700">
                  <div><dt className="inline text-neutral-600">Name: </dt><dd className="inline">{data.profile.full_name}</dd></div>
                  <div><dt className="inline text-neutral-600">Email: </dt><dd className="inline">{data.profile.email}</dd></div>
                  <div><dt className="inline text-neutral-600">Roll number: </dt><dd className="inline">{data.profile.roll_number}</dd></div>
                  <div><dt className="inline text-neutral-600">Program: </dt><dd className="inline">{data.profile.program}</dd></div>
                </dl>
              </DashboardCard>
              <StatCard label="Enrolled courses" value={data.enrolled_courses_count} />
              <StatCard label="Overall attendance" value={formatPercent(data.overall_attendance_percentage)} />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <div className="sm:col-span-2 lg:col-span-2 xl:col-span-3">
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
                <p className="text-sm text-neutral-600">No announcements.</p>
              ) : (
                <ul className="divide-y divide-neutral-200">
                  {data.latest_announcements.map((a, i) => (
                    <li key={`${a.created_at}-${i}`} className="py-2">
                      <p className="font-medium text-neutral-900">
                        {a.title}
                        {a.course_code && <span className="ml-2 text-xs text-neutral-600">{a.course_code}</span>}
                      </p>
                      <p className="text-sm text-neutral-700">{a.body}</p>
                      <p className="text-xs text-neutral-600">{new Date(a.created_at).toLocaleString()}</p>
                    </li>
                  ))}
                </ul>
              )}
            </DashboardCard>
          </div>
        )}
      </ResourceState>
    </div>
  )
}
