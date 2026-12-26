import { CalendarX } from 'lucide-react'
import DashboardCard from '../../components/DashboardCard'
import PageHeader from '../../components/PageHeader'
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
    <div className="space-y-6">
      <PageHeader title="Timetable" />
      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="list">
        {data &&
          (groups.length === 0 ? (
            <DashboardCard title="Weekly schedule">
              <div className="flex flex-col items-center py-4 text-center">
                <CalendarX className="h-10 w-10 text-neutral-400" aria-hidden="true" />
                <p className="mt-3 text-sm text-neutral-600">No teaching slots are scheduled for you.</p>
              </div>
            </DashboardCard>
          ) : (
            <div className="space-y-6">
              {groups.map((g) => (
                <DashboardCard key={g.day} title={g.day}>
                  <ul className="divide-y divide-neutral-200 text-sm">
                    {g.slots.map((s, i) => (
                      <li key={`${s.course_id}-${s.start_time}-${i}`} className="flex gap-4 py-2">
                        <span className="w-28 shrink-0 font-medium text-neutral-700">
                          {formatTime(s.start_time)} - {formatTime(s.end_time)}
                        </span>
                        <span className="min-w-0 text-neutral-900">
                          {s.course_code} - {s.course_title}
                        </span>
                      </li>
                    ))}
                  </ul>
                </DashboardCard>
              ))}
            </div>
          ))}
      </ResourceState>
    </div>
  )
}
