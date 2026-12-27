import {
  ATTENDANCE_THRESHOLDS,
  GRADE_TONES,
  MISSABLE_LABELS,
  MISSABLE_THRESHOLDS,
  OCCUPANCY_THRESHOLDS,
  PRIORITY_TONES,
  SCORE_THRESHOLDS,
  STATUS_TONES,
  TONE_LABELS,
} from '../config/toneThresholds'

export function toNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string') return null
  const text = value.trim().replace(/%$/, '').trim()
  if (!text) return null
  const n = Number(text)
  return Number.isFinite(n) ? n : null
}

export function normalizeStatus(value) {
  if (value === null || value === undefined) return ''
  return String(value).toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
}

function lowIsBad(n, { danger, warning }) {
  if (n < danger) return 'danger'
  if (n < warning) return 'warning'
  return 'success'
}

function highIsBad(n, { danger, warning }) {
  if (n >= danger) return 'danger'
  if (n >= warning) return 'warning'
  return 'success'
}

function gradeTone(value) {
  if (typeof value !== 'string') return 'neutral'
  const match = /^([A-Fa-f])[+-]?$/.exec(value.trim())
  if (!match) return 'neutral'
  return GRADE_TONES[match[1].toUpperCase()] ?? 'neutral'
}

export function getTone(kind, value) {
  if (kind === 'status') {
    const key = normalizeStatus(value)
    return Object.prototype.hasOwnProperty.call(STATUS_TONES, key) ? STATUS_TONES[key] : 'neutral'
  }
  if (kind === 'priority') {
    const key = normalizeStatus(value)
    return Object.prototype.hasOwnProperty.call(PRIORITY_TONES, key) ? PRIORITY_TONES[key] : 'neutral'
  }
  if (kind === 'grade') return gradeTone(value)
  const n = toNumber(value)
  if (n === null) return 'neutral'
  if (kind === 'attendance') return lowIsBad(n, ATTENDANCE_THRESHOLDS)
  if (kind === 'score') return lowIsBad(n, SCORE_THRESHOLDS)
  if (kind === 'occupancy') return highIsBad(n, OCCUPANCY_THRESHOLDS)
  return 'neutral'
}

export function toneLabel(kind, tone) {
  const labels = TONE_LABELS[kind]
  return (labels && Object.prototype.hasOwnProperty.call(labels, tone) && labels[tone]) || ''
}

/** Tone for the number of classes a student can still miss. Display only; the count comes from the backend. */
export function getMissableTone(value) {
  const n = toNumber(value)
  if (n === null) return 'neutral'
  if (n <= MISSABLE_THRESHOLDS.danger) return 'danger'
  if (n <= MISSABLE_THRESHOLDS.warning) return 'warning'
  return 'success'
}

export function missableLabel(value) {
  return MISSABLE_LABELS[getMissableTone(value)] ?? ''
}
