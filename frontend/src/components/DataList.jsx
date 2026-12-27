import { useMemo, useReducer } from 'react'
import { Search } from 'lucide-react'
import Button from './ui/Button'
import EmptyState from './ui/EmptyState'
import Input from './ui/Input'
import Table from './ui/Table'
import CardList, { renderCell } from './CardList'
import { isNumericColumn } from '../utils/tableDisplay'
import useMediaQuery from '../hooks/useMediaQuery'
import {
  DEFAULT_PAGE_SIZE,
  clampPage,
  filterRows,
  listQueryReducer,
  pageCount,
  paginate,
  sortRows,
} from '../utils/listQuery'

const INITIAL_STATE = { query: '', sort: null, page: 1 }

/**
 * Searchable, sortable, paginated list. Table at 640 px and above, cards below.
 * All work happens in the browser on the rows passed in.
 */
export default function DataList({
  columns = [],
  data = [],
  emptyMessage = 'No data available.',
  pageSize = DEFAULT_PAGE_SIZE,
  searchLabel = 'Search',
  searchable = true,
  getRowKey,
}) {
  const [state, dispatch] = useReducer(listQueryReducer, INITIAL_STATE)
  const isWide = useMediaQuery('(min-width: 640px)', true)
  const rows = data ?? []

  // Status columns render through StatusBadge; the Table and CardList share the same cell logic.
  const viewColumns = useMemo(
    () =>
      columns.map((column) => ({
        ...column,
        numeric: isNumericColumn(column, rows),
        render: (row) => renderCell(column, row),
      })),
    [columns, rows],
  )

  const filtered = useMemo(() => filterRows(rows, columns, state.query), [rows, columns, state.query])
  const sorted = useMemo(() => sortRows(filtered, columns, state.sort), [filtered, columns, state.sort])
  const totalPages = pageCount(sorted.length, pageSize)
  const page = clampPage(state.page, sorted.length, pageSize)
  const visible = paginate(sorted, page, pageSize)
  const showPagination = sorted.length > pageSize
  const hasQuery = state.query.trim() !== ''

  const goTo = (next) =>
    dispatch({ type: 'PAGE', page: next, total: sorted.length, size: pageSize })

  if (rows.length === 0) {
    return <EmptyState message={emptyMessage} />
  }

  return (
    <div className="space-y-4">
      {searchable && (
        <div className="relative max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500"
            aria-hidden="true"
          />
          <Input
            type="search"
            ariaLabel={searchLabel}
            placeholder={searchLabel}
            value={state.query}
            onChange={(event) => dispatch({ type: 'SEARCH', query: event.target.value })}
            className="pl-9"
          />
        </div>
      )}

      {sorted.length === 0 && hasQuery ? (
        <EmptyState message={`No results match "${state.query.trim()}".`} />
      ) : isWide ? (
        <Table
          columns={viewColumns}
          rows={visible}
          sort={state.sort}
          onSort={(key) => dispatch({ type: 'SORT', key })}
          rowKey={getRowKey}
        />
      ) : (
        <CardList columns={columns} rows={visible} rowKey={getRowKey} />
      )}

      {showPagination && (
        <nav aria-label="Pagination" className="flex items-center justify-between gap-3">
          <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => goTo(page - 1)}>
            Previous
          </Button>
          <span className="text-sm text-neutral-600">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => goTo(page + 1)}
          >
            Next
          </Button>
        </nav>
      )}
    </div>
  )
}

