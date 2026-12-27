import ToneBadge from '../../components/ToneBadge'
import { toNumber } from '../../utils/getTone'
import { formatScore } from '../../utils/formatNumber'

/** Display-only percentage of one assessment, used to colour its badge. */
export function scorePercent(score, max) {
  const s = toNumber(score)
  const m = toNumber(max)
  return s === null || m === null || m <= 0 ? null : (s / m) * 100
}

/** "22 / 30" with a coloured percentage badge beside it. */
export default function ScoreCell({ score, max }) {
  const pct = scorePercent(score, max)
  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-2">
      <span className="tabular-nums">{formatScore(score, max)}</span>
      {pct !== null && <ToneBadge kind="score" value={pct} />}
    </span>
  )
}
