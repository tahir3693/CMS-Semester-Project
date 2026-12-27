import DashboardCard from '../../components/DashboardCard'
import DataList from '../../components/DataList'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import useApiResource from '../../hooks/useApiResource'

function formatDateTime(value) {
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? String(value ?? '') : d.toLocaleString()
}

const columns = [
  { key: 'title', header: 'Title', sortable: true },
  {
    key: 'body',
    header: 'Message',
    render: (a) => <span className="whitespace-pre-line">{a.body}</span>,
  },
  {
    key: 'course_code',
    header: 'From',
    sortable: true,
    render: (a) => a.course_code ?? 'University',
    searchValue: (a) => a.course_code ?? 'University',
    sortValue: (a) => a.course_code ?? 'University',
  },
  {
    key: 'created_at',
    header: 'Posted',
    sortable: true,
    render: (a) => formatDateTime(a.created_at),
    sortValue: (a) => new Date(a.created_at).getTime() || 0,
  },
]

export default function Announcements() {
  const { data, loading, error, reload } = useApiResource('/students/me/announcements')

  return (
    <div className="space-y-6">
      <PageHeader title="Announcements" />
      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="list">
        {data && (
          <DashboardCard title="All announcements">
            <DataList
              columns={columns}
              data={data}
              emptyMessage="No announcements."
              searchLabel="Search announcements"
            />
          </DashboardCard>
        )}
      </ResourceState>
    </div>
  )
}
