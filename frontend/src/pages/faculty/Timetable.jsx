import DashboardCard from '../../components/DashboardCard'
import ResourceState from '../../components/ResourceState'
import useApiResource from '../../hooks/useApiResource'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

function formatTime(value) {
  return String(value ?? '').slice(0, 5)
}

export function groupByDay(slots) {
  return DAYS.map((day) => ({
    day,
    slots: slots
      .filter((s) => String(s.day_of_week).toLowerCase() === day.toLowerCase())
      .sort((a, b) => String(a.start_time).localeCompare(String(b.start_time))),
  })).filter((g) => g.slots.length > 0)
}

export default function Timetable() {
  const { data, loading, error, reload } = useApiResource('/faculty/me/timetable')
  const groups = data ? groupByDay(data) : []

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-900">Teaching Timetable</h2>
      <ResourceState loading={loading} error={error} onRetry={reload}>
        {data &&
          (groups.length === 0 ? (
            <DashboardCard title="Weekly schedule">
              <p className="py-4 text-center text-sm text-gray-500">No teaching slots are scheduled for you.</p>
            </DashboardCard>
          ) : (
            groups.map((g) => (
              <DashboardCard key={g.day} title={g.day}>
                <ul className="divide-y divide-gray-100 text-sm">
                  {g.slots.map((s, i) => (
                    <li key={`${s.course_id}-${s.start_time}-${i}`} className="flex gap-4 py-2">
                      <span className="w-28 shrink-0 font-medium text-gray-700">
                        {formatTime(s.start_time)} - {formatTime(s.end_time)}
                      </span>
                      <span className="min-w-0 text-gray-900">
                        {s.course_code} - {s.course_title}
                      </span>
                    </li>
                  ))}
                </ul>
              </DashboardCard>
            ))
          ))}
      </ResourceState>
    </div>
  )
}
