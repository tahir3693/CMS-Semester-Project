import { useMemo } from 'react'
import DashboardCard from '../../components/DashboardCard'
import DataList from '../../components/DataList'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import Badge from '../../components/ui/Badge'
import useApiResource from '../../hooks/useApiResource'
import { formatLabel } from '../../utils/formatLabel'
import { formatDateTime } from '../../utils/formatNumber'

const UNIVERSITY = 'University'

function source(a) {
  return a.course_code ?? UNIVERSITY
}

const columns = [
  {
    key: 'title',
    header: 'Title',
    sortable: true,
    render: (a) => <span className="break-words font-medium">{a.title}</span>,
  },
  {
    key: 'body',
    header: 'Message',
    render: (a) => <span className="whitespace-pre-line break-words">{a.body}</span>,
  },
  {
    key: 'category',
    header: 'Category',
    sortable: true,
    render: (a) => (a.category ? <Badge tone="primary">{formatLabel(a.category)}</Badge> : formatLabel(null)),
    searchValue: (a) => formatLabel(a.category),
    sortValue: (a) => formatLabel(a.category),
  },
  {
    key: 'course_code',
    header: 'From',
    sortable: true,
    render: (a) => (a.course_code ? <Badge>{formatLabel(a.course_code)}</Badge> : UNIVERSITY),
    searchValue: source,
    sortValue: source,
  },
  {
    key: 'created_at',
    header: 'Posted',
    sortable: true,
    render: (a) => <span className="whitespace-nowrap">{formatDateTime(a.created_at)}</span>,
    searchValue: (a) => formatDateTime(a.created_at),
    sortValue: (a) => new Date(a.created_at).getTime() || 0,
  },
]

export default function Announcements() {
  const { data, loading, error, reload } = useApiResource('/students/me/announcements')
  const visibleColumns = useMemo(
    () => (data?.some((a) => a.category) ? columns : columns.filter((c) => c.key !== 'category')),
    [data],
  )

  return (
    <div className="space-y-6">
      <PageHeader title="Announcements" />
      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="list">
        {data && (
          <DashboardCard>
            <DataList
              columns={visibleColumns}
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
