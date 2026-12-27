import Badge from '../../components/ui/Badge'
import ProgressBar from '../../components/ProgressBar'
import ToneBadge from '../../components/ToneBadge'
import { ATTENDANCE_THRESHOLDS } from '../../config/toneThresholds'
import { getTone, toNumber } from '../../utils/getTone'
import { EMPTY_VALUE } from '../../utils/formatNumber'

/** True when the percentage is a number strictly below the danger threshold. */
export function isBelowAttendanceThreshold(value) {
  const n = toNumber(value)
  return n !== null && n < ATTENDANCE_THRESHOLDS.danger
}

export function BelowThresholdBadge() {
  return <Badge tone="danger">Below {ATTENDANCE_THRESHOLDS.danger}%</Badge>
}

/** Attendance percentage as a toned badge, optional progress bar and a below-threshold flag. */
export default function AttendanceCell({ value, showBar = false, label }) {
  if (toNumber(value) === null) return <span className="text-neutral-600">{EMPTY_VALUE}</span>
  return (
    <div className="flex min-w-32 flex-col gap-1">
      <div className="flex flex-wrap items-center gap-1">
        <ToneBadge kind="attendance" value={value} />
        {isBelowAttendanceThreshold(value) && <BelowThresholdBadge />}
      </div>
      {showBar && <ProgressBar value={value} tone={getTone('attendance', value)} label={label} />}
    </div>
  )
}
