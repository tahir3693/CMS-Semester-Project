import Badge from './ui/Badge'
import { getTone, toneLabel } from '../utils/getTone'
import { formatLabel } from '../utils/formatLabel'
import { formatNumber, formatPercent } from '../utils/formatNumber'

const KIND_NAME = {
  attendance: 'Attendance',
  score: 'Score',
  grade: 'Grade',
  occupancy: 'Occupancy',
  status: 'Status',
}
const NUMERIC = ['attendance', 'score', 'occupancy']
const BADGE_TONE = { info: 'primary' }

export default function ToneBadge({ kind, value, label, showValue = true }) {
  const tone = getTone(kind, value)
  const level = toneLabel(kind, tone)
  const name = KIND_NAME[kind] ?? formatLabel(kind)
  const numeric = NUMERIC.includes(kind)

  let shown
  let spoken
  if (numeric) {
    shown = formatPercent(value)
    spoken = tone === 'neutral' ? 'not available' : `${formatNumber(value, 1)} percent`
  } else {
    shown = formatLabel(value)
    spoken = tone === 'neutral' && shown === '\u2014' ? 'not available' : shown
  }
  const visible = [showValue ? (label ?? shown) : label, level].filter(Boolean).join(' \u00b7 ') || shown
  const accessible = [`${name} ${spoken}`, level].filter(Boolean).join(', ')

  return (
    <Badge tone={BADGE_TONE[tone] ?? tone} data-tone={tone}>
      <span aria-hidden="true">{visible}</span>
      <span className="sr-only">{accessible}</span>
    </Badge>
  )
}
