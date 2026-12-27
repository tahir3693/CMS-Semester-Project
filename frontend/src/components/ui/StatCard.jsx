import Card from './Card'
import { toneTextClass } from '../../utils/toneClasses'

const TONES = ['success', 'warning', 'danger', 'info', 'neutral']

/** `tone` colours the value; `toneLabel` adds a text label so colour is never the only cue. */
export default function StatCard({ label, value, secondaryText, icon: Icon, trend, tone, toneLabel }) {
  const hasTone = TONES.includes(tone)
  return (
    <Card as="div">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-sm text-neutral-600">{label}</p>
        {Icon && (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700 dark:bg-primary-900 dark:text-primary-100">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
        )}
      </div>
      <p
        data-tone={hasTone ? tone : undefined}
        className={`mt-1 break-words text-2xl font-semibold ${hasTone ? toneTextClass(tone) : 'text-neutral-900'}`}
      >
        {value}
      </p>
      {hasTone && toneLabel && (
        <p data-testid="stat-tone-label" className={`mt-1 text-xs font-medium ${toneTextClass(tone)}`}>
          {toneLabel}
        </p>
      )}
      {trend && <p className="mt-1 text-xs font-medium text-neutral-600">{trend}</p>}
      {secondaryText && <p className="mt-1 text-xs text-neutral-600">{secondaryText}</p>}
    </Card>
  )
}
