import ProgressBar from '../../components/ProgressBar'
import ToneBadge from '../../components/ToneBadge'
import { getTone } from '../../utils/getTone'
import { formatNumber } from '../../utils/formatNumber'

/** One occupancy row: name, tone badge with text level, progress bar and bed counts. */
export default function OccupancyMeter({ name, occupied, total, percent }) {
  const tone = getTone('occupancy', percent)
  return (
    <li className="min-w-0 space-y-1" data-testid="occupancy-meter">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 break-words text-sm font-medium text-neutral-900">{name}</span>
        <ToneBadge kind="occupancy" value={percent} />
      </div>
      <ProgressBar value={percent} tone={tone} label={`${name} occupancy`} />
      <p className="text-xs text-neutral-600">
        {formatNumber(occupied)} of {formatNumber(total)} beds occupied
      </p>
    </li>
  )
}

/** Overall meter followed by one meter per building. Renders nothing when there are no beds. */
export function OccupancyList({ overall, buildings = [] }) {
  if (!overall && buildings.length === 0) return null
  return (
    <ul className="space-y-4">
      {overall && <OccupancyMeter name="Overall" {...overall} />}
      {buildings.map((b) => (
        <OccupancyMeter
          key={b.building}
          name={b.building || 'Unnamed building'}
          occupied={b.occupied}
          total={b.total}
          percent={b.percent}
        />
      ))}
    </ul>
  )
}
