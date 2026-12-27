import { formatLabel } from './formatLabel'
import { EMPTY_VALUE } from './formatNumber'

// Display-only helpers shared by Table, CardList and DataTable.

const HAS_UPPERCASE = /[A-Z]/

/** Raw keys such as "attendance_percentage" or lowercase text go through formatLabel; human text stays. */
export function headerLabel(header) {
  if (typeof header !== 'string') return header
  const text = header.trim()
  if (!text || HAS_UPPERCASE.test(text)) return header
  return formatLabel(text)
}

/** Default text for a cell with no custom renderer. */
export function isEmptyCell(value) {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '')
}

export function defaultCellValue(value) {
  return isEmptyCell(value) ? EMPTY_VALUE : value
}

/** A column is numeric when flagged, or when it has no renderer and every filled value is a number. */
export function isNumericColumn(column, rows = []) {
  if (column?.numeric === true || column?.align === 'right') return true
  if (column?.numeric === false || column?.align === 'left') return false
  if (column?.render || column?.type === 'status') return false
  const filled = rows.map((r) => r?.[column.key]).filter((v) => !isEmptyCell(v))
  return filled.length > 0 && filled.every((v) => typeof v === 'number' && Number.isFinite(v))
}

/** Plain text of a cell value to use as a title tooltip, or undefined. */
export function cellTitle(value) {
  return typeof value === 'string' && value.length > 24 ? value : undefined
}

/** Lowercase alphanumeric form used to compare two display strings. */
export function normalizeText(value) {
  return String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

