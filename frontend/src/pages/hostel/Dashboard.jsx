import { BedDouble, Building2, Clock, FileText, Gauge, MessageSquareWarning } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import QuickActions from '../../components/QuickActions'
import ResourceState from '../../components/ResourceState'
import StatCard from '../../components/StatCard'
import ToneBadge from '../../components/ToneBadge'
import ChartCard from '../../components/charts/ChartCard'
import OccupancyChart from '../../components/charts/OccupancyChart'
import Card from '../../components/ui/Card'
import { quickActionsFor } from '../../config/quickActions'
import useApiResource from '../../hooks/useApiResource'
import { bedOccupancy, occupancyByBuilding, occupancyPercent } from '../../utils/dashboardData'
import { formatNumber, formatPercent } from '../../utils/formatNumber'
import { OccupancyList } from './OccupancyMeter'

export default function Dashboard() {
  const { data, loading, error, reload } = useApiResource('/hostel/dashboard')
  const { data: rooms } = useApiResource('/hostel/rooms')

  // Chart is omitted while rooms load, when the request fails, or when no beds exist.
  const roomList = Array.isArray(rooms) ? rooms : null
  const counts = bedOccupancy(roomList)
  const noRooms = roomList !== null && roomList.length === 0
  const buildings = occupancyByBuilding(roomList)

  // Overall occupancy: the dashboard totals first, bed counts from the room list as fallback.
  const totalBeds = data?.total_beds ?? counts?.total
  const occupiedBeds = data?.occupied_beds ?? counts?.occupied
  const overallPercent = occupancyPercent(occupiedBeds, totalBeds)
  const overall =
    overallPercent === null ? null : { occupied: occupiedBeds, total: totalBeds, percent: overallPercent }

  const showChart = Boolean(counts) || noRooms
  const showMeters = Boolean(overall) || buildings.length > 0

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" />
      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="cards">
        {data && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <StatCard label="Total rooms" value={formatNumber(data.total_rooms)} icon={Building2} />
              <StatCard label="Available beds" value={formatNumber(data.available_beds)} icon={BedDouble} />
              <StatCard
                label="Overall occupancy"
                value={formatPercent(overallPercent)}
                icon={Gauge}
                trend={overallPercent === null ? undefined : <ToneBadge kind="occupancy" value={overallPercent} showValue={false} />}
              />
              <StatCard label="Pending applications" value={formatNumber(data.pending_applications)} icon={FileText} />
              <StatCard label="Open complaints" value={formatNumber(data.open_complaints)} icon={MessageSquareWarning} />
              <StatCard
                label="In progress complaints"
                value={formatNumber(data.in_progress_complaints)}
                icon={Clock}
              />
            </div>
            <QuickActions actions={quickActionsFor('hostel_admin')} />
            {(showMeters || showChart) && (
              <div className={`grid grid-cols-1 gap-4 ${showMeters && showChart ? 'lg:grid-cols-2' : ''}`}>
                {showMeters && (
                  <Card title="Occupancy by building">
                    <OccupancyList overall={overall} buildings={buildings} />
                  </Card>
                )}
                {showChart && (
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
              </div>
            )}
          </>
        )}
      </ResourceState>
    </div>
  )
}
