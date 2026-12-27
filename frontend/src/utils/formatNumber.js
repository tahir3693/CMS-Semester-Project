import { toNumber } from './getTone'

export const EMPTY_VALUE = '\u2014'
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n) => String(n).padStart(2, '0')

export function formatNumber(value, maxDecimals = 2) {
  const n = toNumber(value)
  if (n === null) return EMPTY_VALUE
  return n.toLocaleString('en-US', { maximumFractionDigits: maxDecimals, useGrouping: false })
}

export function formatScore(obtained, total) {
  const got = formatNumber(obtained)
  if (got === EMPTY_VALUE) return EMPTY_VALUE
  const out = formatNumber(total)
  return out === EMPTY_VALUE ? got : `${got} / ${out}`
}

export function formatPercent(value) {
  const n = toNumber(value)
  if (n === null) return EMPTY_VALUE
  return `${formatNumber(n, 1)}%`
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/

// Date-only strings are built from their parts so no timezone shift can occur.
function parseDate(value) {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'string') {
    const text = value.trim()
    const m = DATE_ONLY.exec(text)
    if (m) {
      const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
      return d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3])
        ? { date: d, dateOnly: true }
        : null
    }
    if (!text) return null
    const d = new Date(text)
    return Number.isNaN(d.getTime()) ? null : { date: d, dateOnly: false }
  }
  if (value instanceof Date || typeof value === 'number') {
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? null : { date: d, dateOnly: false }
  }
  return null
}

const datePart = (d) => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
const timePart = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`

export function formatDate(value) {
  const parsed = parseDate(value)
  return parsed ? datePart(parsed.date) : EMPTY_VALUE
}

export function formatDateTime(value) {
  const parsed = parseDate(value)
  if (!parsed) return EMPTY_VALUE
  return parsed.dateOnly ? datePart(parsed.date) : `${datePart(parsed.date)}, ${timePart(parsed.date)}`
}

export function formatTime(value) {
  if (typeof value === 'string') {
    const m = /^\s*(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*$/.exec(value)
    if (m) return Number(m[1]) <= 23 && Number(m[2]) <= 59 ? `${pad(m[1])}:${m[2]}` : EMPTY_VALUE
  }
  const parsed = parseDate(value)
  return parsed && !parsed.dateOnly ? timePart(parsed.date) : EMPTY_VALUE
}
