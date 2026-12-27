import { toneFillClass } from '../utils/toneClasses'
import { toNumber } from '../utils/getTone'

export default function ProgressBar({ value, tone = 'neutral', label, className = '' }) {
  const n = toNumber(value)
  const pct = n === null ? 0 : Math.min(100, Math.max(0, n))
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(pct * 10) / 10}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={`h-2 w-full overflow-hidden rounded-full bg-neutral-200 ${className}`.trim()}
    >
      <div className={`h-full rounded-full ${toneFillClass(tone)}`} style={{ width: `${pct}%` }} />
    </div>
  )
}
