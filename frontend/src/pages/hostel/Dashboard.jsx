import { BedDouble, Building2, FileText, MessageSquareWarning } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import QuickActions from '../../components/QuickActions'
import ResourceState from '../../components/ResourceState'
import StatCard from '../../components/StatCard'
import ChartCard from '../../components/charts/ChartCard'
import OccupancyChart from '../../components/charts/OccupancyChart'
import { quickActionsFor } from '../../config/quickActions'
import useApiResource from '../../hooks/useApiResource'
import { bedOccupancy } from '../../utils/dashboardData'

export default function Dashboard() {
  const { data, loading, error, reload } = useApiResource('/hostel/dashboard')
  const { data: rooms } = useApiResource('/hostel/rooms')

  // Chart is omitted while rooms load, when the request fails, or when no beds exist.
  const roomList = Array.isArray(rooms) ? rooms : null
  const counts = bedOccupancy(roomList)
  const noRooms = roomList !== null && roomList.length === 0

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" />
      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="cards">
        {data && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <StatCard label="Total rooms" value={data.total_rooms} icon={Building2} />
              <StatCard label="Available beds" value={data.available_beds} icon={BedDouble} />
              <StatCard label="Pending applications" value={data.pending_applications} icon={FileText} />
              <StatCard label="Open complaints" value={data.open_complaints} icon={MessageSquareWarning} />
            </div>
            <QuickActions actions={quickActionsFor('hostel_admin')} />
            {(counts || noRooms) && (
              <ChartCard
                title="Bed occupancy"
                data={counts ? [counts] : []}
                summary={
                  counts
                    ? `Of ${counts.total} beds, ${counts.occupied} occupied, ${counts.available} available and ${counts.unavailable} unavailable.`
                    : ''
                }
                emptyTitle="rooms"
              >
                <OccupancyChart counts={counts} />
              </ChartCard>
            )}
          </>
        )}
      </ResourceState>
    </div>
  )
}
