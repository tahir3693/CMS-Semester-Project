import ResourceState from '../../components/ResourceState'
import StatCard from '../../components/StatCard'
import useApiResource from '../../hooks/useApiResource'

export default function Dashboard() {
  const { data, loading, error, reload } = useApiResource('/hostel/dashboard')

  return (
    <div>
      <h2 className="mb-4 text-xl font-semibold text-gray-900">Hostel Dashboard</h2>
      <ResourceState loading={loading} error={error} onRetry={reload}>
        {data && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Total rooms" value={data.total_rooms} />
            <StatCard label="Available beds" value={data.available_beds} />
            <StatCard label="Pending applications" value={data.pending_applications} />
            <StatCard label="Open complaints" value={data.open_complaints} />
          </div>
        )}
      </ResourceState>
    </div>
  )
}
