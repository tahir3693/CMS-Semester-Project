import Badge, { BADGE_TONES } from './ui/Badge'
import { getTone } from '../utils/getTone'
import { formatLabel } from '../utils/formatLabel'

export const TONE_CLASS = BADGE_TONES

// Badge has no "info" tone; map it to primary.
const BADGE_TONE = { info: 'primary' }

export function toneForStatus(status) {
  const tone = getTone('status', status)
  return tone === 'info' ? 'primary' : tone
}

export default function StatusBadge({ status }) {
  const tone = getTone('status', status)
  return (
    <Badge tone={BADGE_TONE[tone] ?? tone} data-status={status ?? 'unknown'}>
      {formatLabel(status)}
    </Badge>
  )
}
