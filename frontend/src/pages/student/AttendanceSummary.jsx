import ProgressBar from '../../components/ProgressBar'
import ToneBadge from '../../components/ToneBadge'
import Badge from '../../components/ui/Badge'
import Card from '../../components/ui/Card'
import { getMissableTone, getTone, missableLabel } from '../../utils/getTone'
import { formatNumber, formatPercent } from '../../utils/formatNumber'
import { toneTextClass } from '../../utils/toneClasses'

const BADGE_TONE = { info: 'primary' }

/** Coloured percentage, a text level badge and a progress bar. Never colour alone. */
export function AttendanceMeter({ value, label }) {
  const tone = getTone('attendance', value)
  return (
    <div className="flex min-w-32 flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`font-semibold tabular-nums ${toneTextClass(tone)}`}>{formatPercent(value)}</span>
        <ToneBadge kind="attendance" value={value} showValue={false} />
      </div>
      <ProgressBar value={value} tone={tone} label={label} />
    </div>
  )
}

/** "Classes you can still miss": coloured number plus a text label. */
export function MissableValue({ value }) {
  const tone = getMissableTone(value)
  const level = missableLabel(value)
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className={`font-semibold tabular-nums ${toneTextClass(tone)}`}>{formatNumber(value, 0)}</span>
      {level && <Badge tone={BADGE_TONE[tone] ?? tone}>{level}</Badge>}
    </span>
  )
}

export default function AttendanceSummary({ label = 'Overall attendance', value, icon: Icon, missable }) {
  const tone = getTone('attendance', value)
  return (
    <Card as="div">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-neutral-600">{label}</p>
        {Icon && (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700 dark:bg-primary-900 dark:text-primary-100">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
        )}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <span className={`text-2xl font-semibold tabular-nums ${toneTextClass(tone)}`}>{formatPercent(value)}</span>
        <ToneBadge kind="attendance" value={value} showValue={false} />
      </div>
      <ProgressBar value={value} tone={tone} label={label} className="mt-3" />
      {missable !== undefined && missable !== null && (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-neutral-600">
          <span>Classes you can still miss:</span>
          <MissableValue value={missable} />
        </p>
      )}
    </Card>
  )
}
