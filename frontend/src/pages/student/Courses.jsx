import DashboardCard from '../../components/DashboardCard'
import DataTable from '../../components/DataTable'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import useApiResource from '../../hooks/useApiResource'

const columns = [
  { key: 'code', header: 'Course code' },
  { key: 'title', header: 'Title' },
  { key: 'faculty_full_name', header: 'Faculty' },
]

export default function Courses() {
  const { data, loading, error, reload } = useApiResource('/students/me/courses')

  return (
    <div className="space-y-6">
      <PageHeader title="Courses" />
      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="table">
        {data && (
          <DashboardCard title="Enrolled courses">
            <DataTable columns={columns} data={data} emptyMessage="You are not enrolled in any courses." />
          </DashboardCard>
        )}
      </ResourceState>
    </div>
  )
}
