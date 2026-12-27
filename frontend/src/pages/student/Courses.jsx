import DashboardCard from '../../components/DashboardCard'
import DataList from '../../components/DataList'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import useApiResource from '../../hooks/useApiResource'

const columns = [
  { key: 'code', header: 'Course code', sortable: true, render: (c) => <span className="font-medium">{c.code}</span> },
  { key: 'title', header: 'Title', sortable: true },
  { key: 'faculty_full_name', header: 'Faculty', sortable: true },
]

export default function Courses() {
  const { data, loading, error, reload } = useApiResource('/students/me/courses')

  return (
    <div className="space-y-6">
      <PageHeader title="Courses" />
      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="table">
        {data && (
          <DashboardCard title="Enrolled courses">
            <DataList
              columns={columns}
              data={data}
              emptyMessage="You are not enrolled in any courses."
              searchLabel="Search courses"
            />
          </DashboardCard>
        )}
      </ResourceState>
    </div>
  )
}
