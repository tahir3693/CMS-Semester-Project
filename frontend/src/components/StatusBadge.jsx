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

export const TONE_CLASS = {
  success: 'bg-success-100 text-success-800',
  warning: 'bg-warning-100 text-warning-800',
  danger: 'bg-danger-100 text-danger-800',
  neutral: 'bg-neutral-100 text-neutral-700',
}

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
  const style = TONE_CLASS[toneForStatus(status)]
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${style}`}
      data-status={status ?? 'unknown'}
    >
      {formatLabel(status)}
    </span>
  )
}
