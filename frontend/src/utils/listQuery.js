// Pure helpers for Data_List search, sort and pagination. All work happens in the browser
// on rows that are already loaded; nothing here talks to the API.

export const DEFAULT_PAGE_SIZE = 10

function cellValue(row, column) {
  if (typeof column.searchValue === 'function') {
    const v = column.searchValue(row)
    return v == null ? '' : String(v)
  }
  const v = row?.[column.key]
  return v == null ? '' : String(v)
}

/** Joined text of every searchable column of a row. */
export function rowSearchText(row, columns = []) {
  return columns
    .filter((column) => column.searchable !== false)
    .map((column) => cellValue(row, column))
    .join(' ')
}

/** Case-insensitive substring filter. A blank query returns all rows. */
export function filterRows(rows = [], columns = [], query = '') {
  const needle = String(query ?? '').trim().toLowerCase()
  if (!needle) return rows
  return rows.filter((row) => rowSearchText(row, columns).toLowerCase().includes(needle))
}

/** Cycle: unsorted -> asc -> desc -> unsorted. A different key starts at asc. */
export function toggleSort(sort, key) {
  if (!sort || sort.key !== key) return { key, dir: 'asc' }
  if (sort.dir === 'asc') return { key, dir: 'desc' }
  return null
}

function sortKey(row, column) {
  if (typeof column.sortValue === 'function') return column.sortValue(row)
  return row?.[column.key]
}

function compareValues(a, b, numeric) {
  if (numeric) {
    const na = Number(a)
    const nb = Number(b)
    const x = Number.isNaN(na) ? -Infinity : na
    const y = Number.isNaN(nb) ? -Infinity : nb
    if (x === y) return 0
    return x < y ? -1 : 1
  }
  const sa = String(a ?? '').toLowerCase()
  const sb = String(b ?? '').toLowerCase()
  if (sa === sb) return 0
  return sa.localeCompare(sb)
}

/** Stable sort. Numeric columns by number, text columns by case-insensitive text. */
export function sortRows(rows = [], columns = [], sort = null) {
  if (!sort) return rows
  const column = columns.find((c) => c.key === sort.key)
  if (!column) return rows
  const numeric = column.type === 'number'
  const factor = sort.dir === 'desc' ? -1 : 1
  return rows
    .map((row, index) => ({ row, index, key: sortKey(row, column) }))
    .sort((a, b) => factor * compareValues(a.key, b.key, numeric) || a.index - b.index)
    .map((entry) => entry.row)
}

export function pageCount(total, size = DEFAULT_PAGE_SIZE) {
  const safeSize = size > 0 ? size : DEFAULT_PAGE_SIZE
  return Math.max(1, Math.ceil((total || 0) / safeSize))
}

export function clampPage(page, total, size = DEFAULT_PAGE_SIZE) {
  const n = Number.isFinite(page) ? Math.trunc(page) : 1
  return Math.min(Math.max(1, n), pageCount(total, size))
}

export function paginate(rows = [], page = 1, size = DEFAULT_PAGE_SIZE) {
  const safeSize = size > 0 ? size : DEFAULT_PAGE_SIZE
  const current = clampPage(page, rows.length, safeSize)
  const start = (current - 1) * safeSize
  return rows.slice(start, start + safeSize)
}

/**
 * State: { query, sort, page }.
 * SEARCH { query }            sets the query and returns to page 1.
 * SORT   { key }              cycles the sort and keeps the page.
 * PAGE   { page, total, size } sets the page, clamped to the available pages
 *                              (total and size are optional; without total the page is only kept >= 1).
 */
export function listQueryReducer(state, action) {
  switch (action.type) {
    case 'SEARCH':
      return { ...state, query: action.query ?? '', page: 1 }
    case 'SORT':
      return { ...state, sort: toggleSort(state.sort, action.key) }
    case 'PAGE': {
      const page =
        action.total == null
          ? Math.max(1, Number.isFinite(action.page) ? Math.trunc(action.page) : 1)
          : clampPage(action.page, action.total, action.size ?? DEFAULT_PAGE_SIZE)
      return { ...state, page }
    }
    default:
      return state
  }
}
