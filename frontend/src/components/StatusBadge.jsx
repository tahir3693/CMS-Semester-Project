const STATUS_STYLES = {
  pending: 'bg-yellow-100 text-yellow-800',
  approved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
  open: 'bg-blue-100 text-blue-800',
  in_progress: 'bg-orange-100 text-orange-800',
  resolved: 'bg-teal-100 text-teal-800',
  Normal: 'bg-green-100 text-green-800',
  'Needs Attention': 'bg-yellow-100 text-yellow-800',
  'At Risk': 'bg-red-100 text-red-800',
}

const FALLBACK_STYLE = 'bg-gray-100 text-gray-700'

function formatLabel(status) {
  const text = String(status ?? '').replace(/_/g, ' ').trim()
  if (!text) return 'Unknown'
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export default function StatusBadge({ status }) {
  const style = STATUS_STYLES[status] ?? FALLBACK_STYLE
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${style}`}
      data-status={status ?? 'unknown'}
    >
      {formatLabel(status)}
    </span>
  )
}
