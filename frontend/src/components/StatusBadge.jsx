import Badge, { BADGE_TONES } from './ui/Badge'

const STATUS_TONE = {
  approved: 'success',
  resolved: 'success',
  present: 'success',
  Normal: 'success',
  pending: 'warning',
  in_progress: 'warning',
  leave: 'warning',
  'Needs Attention': 'warning',
  rejected: 'danger',
  open: 'danger',
  absent: 'danger',
  'At Risk': 'danger',
}

export const TONE_CLASS = BADGE_TONES

export function toneForStatus(status) {
  return Object.prototype.hasOwnProperty.call(STATUS_TONE, status)
    ? STATUS_TONE[status]
    : 'neutral'
}

function formatLabel(status) {
  const text = String(status ?? '').replace(/_/g, ' ').trim()
  if (!text) return 'Unknown'
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export default function StatusBadge({ status }) {
  return (
    <Badge tone={toneForStatus(status)} data-status={status ?? 'unknown'}>
      {formatLabel(status)}
    </Badge>
  )
}
