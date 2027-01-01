import { toNumber } from './getTone'

export const ATTENDANCE_THRESHOLD = 75
const WARNING_FLOOR = 65

/**
 * The API sends percentages as two-decimal strings ("75.00"). Returns copies of
 * ows where each listed key holds a number (or null when it is not numeric), so
 * the rows can go through toSeries and the chart helpers.
 */
export function withNumericFields(rows, keys) {
  if (!Array.isArray(rows)) return []
  return rows
    .filter((row) => row != null)
    .map((row) => {
      const copy = { ...row }
      for (const key of keys) copy[key] = toNumber(row[key])
      return copy
    })
}

/**
 * Converts API rows to chart points. Keeps rows whose label is a string and
 * whose value is a finite number. Does not round or clamp values.
 */
export function toSeries(rows, labelKey, valueKey) {
  if (!Array.isArray(rows)) return []
  return rows
    .filter(
      (row) =>
        row != null &&
        typeof row[labelKey] === 'string' &&
        typeof row[valueKey] === 'number' &&
        Number.isFinite(row[valueKey]),
    )
    .map((row) => ({ label: row[labelKey], value: row[valueKey] }))
}

/** 'success' at 75 or more, 'warning' from 65 up to below 75, 'danger' below 65. */
export function attendanceColorKey(value) {
  if (value >= ATTENDANCE_THRESHOLD) return 'success'
  if (value >= WARNING_FLOOR) return 'warning'
  return 'danger'
}

/** Text alternative listing every label and value, e.g. "Course A: 82%, Course B: 61%." */
export function summarizeSeries(series, unit = '%') {
  if (!Array.isArray(series) || series.length === 0) return ''
  return `${series.map((point) => `${point.label}: ${point.value}${unit}`).join(', ')}.`
}
