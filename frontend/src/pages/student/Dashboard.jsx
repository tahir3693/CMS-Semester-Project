import { Link } from 'react-router-dom'
import { BookOpen, ClipboardCheck } from 'lucide-react'
import DashboardCard from '../../components/DashboardCard'
import DataTable from '../../components/DataTable'
import ResourceState from '../../components/ResourceState'
import PageHeader from '../../components/PageHeader'
import StatCard from '../../components/StatCard'
import StatusBadge from '../../components/StatusBadge'
import Badge from '../../components/ui/Badge'
import EmptyState from '../../components/ui/EmptyState'
import ChartCard from '../../components/charts/ChartCard'
import AttendanceChart from '../../components/charts/AttendanceChart'
import TrendChart from '../../components/charts/TrendChart'
import useApiResource from '../../hooks/useApiResource'
import { quickActionsFor } from '../../config/quickActions'
import { percentageTrend, recentAnnouncements } from '../../utils/dashboardData'
import { summarizeSeries, toSeries } from '../../utils/chartData'
import { formatLabel } from '../../utils/formatLabel'
import { formatDateTime } from '../../utils/formatNumber'
import AttendanceSummary from './AttendanceSummary'
import ScoreCell from './ScoreCell'

const resultColumns = [
  { key: 'course_code', header: 'Course' },
  {
    key: 'course_title',
    header: 'Title',
    render: (r) => <span className="break-words">{r.course_title}</span>,
  },
  { key: 'assessment_type', header: 'Assessment', render: (r) => formatLabel(r.assessment_type) },
  {
    key: 'score',
    header: 'Score',
    align: 'right',
    render: (r) => <ScoreCell score={r.score} max={r.max_score} />,
  },
]

function HostelStatus({ application }) {
  if (!application) return <p className="text-sm text-neutral-700">No application submitted</p>
  return (
    <div className="space-y-1 text-sm text-neutral-700">
      <p className="flex items-center gap-2">
        <span>Status:</span>
        <StatusBadge status={application.status} />
      </p>
      {application.status === 'rejected' && application.rejection_reason && (
        <p className="break-words text-danger-700">Reason: {application.rejection_reason}</p>
      )}
    </div>
  )
}

export default function Dashboard() {
  const { data, loading, error, reload } = useApiResource('/students/me/dashboard')
  // Supplementary GET calls to endpoints the Attendance and Results pages already use.
  const { data: attendance } = useApiResource('/students/me/attendance')
  const { data: results } = useApiResource('/students/me/results')

  const attendanceRows = Array.isArray(attendance?.courses)
    ? toSeries(
        attendance.courses.map((c) => ({ ...c, attendance_percentage: Number(c.attendance_percentage) })),
        'course_code',
        'attendance_percentage',
      ).map((p) => ({ course_code: p.label, attendance_percentage: p.value }))
    : []
  const trend = percentageTrend(results?.courses)
  const quickActions = quickActionsFor('student')
  const announcements = data ? recentAnnouncements(data.latest_announcements) : []
  const bothCharts = attendanceRows.length > 0 && Boolean(trend)

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" />
      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="cards-table">
        {data && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="min-w-0 sm:col-span-2 lg:col-span-1">
                <DashboardCard title="Profile">
                  <dl className="space-y-1 text-sm text-neutral-700">
                    <div><dt className="inline text-neutral-600">Name: </dt><dd className="inline break-words">{data.profile.full_name}</dd></div>
                    <div><dt className="inline text-neutral-600">Email: </dt><dd className="inline break-all">{data.profile.email}</dd></div>
                    <div><dt className="inline text-neutral-600">Roll number: </dt><dd className="inline break-words">{data.profile.roll_number}</dd></div>
                    <div><dt className="inline text-neutral-600">Program: </dt><dd className="inline">{formatLabel(data.profile.program)}</dd></div>
                  </dl>
                </DashboardCard>
              </div>
              <StatCard label="Enrolled courses" value={data.enrolled_courses_count} icon={BookOpen} />
              <AttendanceSummary value={data.overall_attendance_percentage} icon={ClipboardCheck} />
            </div>
            <DashboardCard title="Quick actions">
              <div className="flex flex-wrap gap-3">
                {quickActions.map(({ label, path, icon: Icon }) => (
                  <Link
                    key={path}
                    to={path}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-neutral-300 bg-surface px-4 py-2 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-50"
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {label}
                  </Link>
                ))}
              </div>
            </DashboardCard>
            {(attendanceRows.length > 0 || trend) && (
              <div className={`grid grid-cols-1 gap-4 ${bothCharts ? 'lg:grid-cols-2' : ''}`.trim()}>
                {attendanceRows.length > 0 && (
                  <ChartCard
                    title="Attendance by course"
                    data={attendanceRows}
                    summary={summarizeSeries(toSeries(attendanceRows, 'course_code', 'attendance_percentage'))}
                    emptyTitle="attendance data"
                  >
                    <AttendanceChart rows={attendanceRows} labelKey="course_code" />
                  </ChartCard>
                )}
                {trend && (
                  <ChartCard
                    title="Percentage by course"
                    data={trend}
                    summary={summarizeSeries(trend)}
                    emptyTitle="results"
                  >
                    <TrendChart data={trend} name="Percentage" />
                  </ChartCard>
                )}
              </div>
            )}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="min-w-0 lg:col-span-2">
                <DashboardCard title="Latest results">
                  <DataTable
                    columns={resultColumns}
                    data={data.latest_results}
                    emptyMessage="No published results yet."
                  />
                </DashboardCard>
              </div>
              <div className="min-w-0">
                <DashboardCard title="Hostel application">
                  <HostelStatus application={data.hostel_application} />
                </DashboardCard>
              </div>
            </div>
            <DashboardCard title="Latest announcements">
              {announcements.length === 0 ? (
                <EmptyState itemName="announcements" />
              ) : (
                <ul className="divide-y divide-neutral-200">
                  {announcements.map((a, i) => (
                    <li key={`${a.created_at}-${i}`} className="py-2">
                      <p className="flex flex-wrap items-center gap-2 font-medium text-neutral-900">
                        <span className="min-w-0 break-words">{a.title}</span>
                        {a.category && <Badge tone="primary">{formatLabel(a.category)}</Badge>}
                        {a.course_code && <Badge>{formatLabel(a.course_code)}</Badge>}
                      </p>
                      <p className="whitespace-pre-line break-words text-sm text-neutral-700">{a.body}</p>
                      <p className="text-xs text-neutral-600">{formatDateTime(a.created_at)}</p>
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
