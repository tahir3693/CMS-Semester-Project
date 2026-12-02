import DashboardCard from '../../components/DashboardCard'
import DataTable from '../../components/DataTable'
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
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-900">My Courses</h2>
      <ResourceState loading={loading} error={error} onRetry={reload}>
        {data && (
          <DashboardCard title="Enrolled courses">
            <DataTable columns={columns} data={data} emptyMessage="You are not enrolled in any courses." />
          </DashboardCard>
        )}
      </ResourceState>
    </div>
  )
}
