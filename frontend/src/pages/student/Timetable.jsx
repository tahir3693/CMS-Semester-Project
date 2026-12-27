import DashboardCard from '../../components/DashboardCard'
import DataList from '../../components/DataList'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import useApiResource from '../../hooks/useApiResource'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

function formatTime(value) {
  return String(value ?? '').slice(0, 5)
}

function dayIndex(slot) {
  return DAYS.findIndex((d) => d.toLowerCase() === String(slot.day_of_week).toLowerCase())
}

function dayLabel(slot) {
  const i = dayIndex(slot)
  return i >= 0 ? DAYS[i] : String(slot.day_of_week ?? '')
}

function orderedRows(slots) {
  return slots
    .filter((s) => dayIndex(s) >= 0)
    .sort((a, b) => dayIndex(a) - dayIndex(b) || String(a.start_time).localeCompare(String(b.start_time)))
    .map((s, i) => ({ ...s, id: `${s.course_code}-${s.day_of_week}-${s.start_time}-${i}` }))
}

const columns = [
  {
    key: 'day_of_week',
    header: 'Day',
    sortable: true,
    render: dayLabel,
    searchValue: dayLabel,
    sortValue: dayIndex,
    type: 'number',
  },
  {
    key: 'start_time',
    header: 'Time',
    sortable: true,
    render: (s) => `${formatTime(s.start_time)} - ${formatTime(s.end_time)}`,
    searchValue: (s) => `${formatTime(s.start_time)} - ${formatTime(s.end_time)}`,
    sortValue: (s) => String(s.start_time ?? ''),
  },
  {
    key: 'course_code',
    header: 'Course',
    sortable: true,
    render: (s) => `${s.course_code} - ${s.course_title}`,
    searchValue: (s) => `${s.course_code} ${s.course_title}`,
  },
]

export default function Timetable() {
  const { data, loading, error, reload } = useApiResource('/students/me/timetable')
  const rows = data ? orderedRows(data) : []

  return (
    <div className="space-y-6">
      <PageHeader title="Timetable" />
      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="list">
        {data && (
          <DashboardCard title="Weekly schedule">
            <DataList
              columns={columns}
              data={rows}
              emptyMessage="No timetable slots are scheduled for you."
              searchLabel="Search timetable"
            />
          </DashboardCard>
        )}
      </ResourceState>
    </div>
  )
}
