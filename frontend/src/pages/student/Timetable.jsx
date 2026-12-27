import DashboardCard from '../../components/DashboardCard'
import DataList from '../../components/DataList'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import useApiResource from '../../hooks/useApiResource'
import { formatLabel } from '../../utils/formatLabel'
import { formatTime } from '../../utils/formatNumber'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

function dayIndex(slot) {
  return DAYS.findIndex((d) => d.toLowerCase() === String(slot.day_of_week).toLowerCase())
}

function dayLabel(slot) {
  const i = dayIndex(slot)
  return formatLabel(i >= 0 ? DAYS[i] : slot.day_of_week)
}

function timeRange(slot) {
  return `${formatTime(slot.start_time)} - ${formatTime(slot.end_time)}`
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
  },
  {
    key: 'start_time',
    header: 'Time',
    sortable: true,
    render: (s) => <span className="whitespace-nowrap tabular-nums">{timeRange(s)}</span>,
    searchValue: timeRange,
    sortValue: (s) => String(s.start_time ?? ''),
  },
  {
    key: 'course_code',
    header: 'Course',
    sortable: true,
    render: (s) => <span className="break-words">{`${s.course_code} - ${s.course_title}`}</span>,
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
