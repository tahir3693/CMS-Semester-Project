import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react'

function ariaSortFor(col, sort) {
  if (!col.sortable) return undefined
  if (sort && sort.key === col.key) return sort.dir === 'desc' ? 'descending' : 'ascending'
  return 'none'
}

function SortIcon({ active, dir }) {
  const cls = 'h-4 w-4'
  if (!active) return <ChevronsUpDown className={`${cls} text-neutral-400`} aria-hidden="true" />
  return dir === 'desc' ? (
    <ArrowDown className={cls} aria-hidden="true" />
  ) : (
    <ArrowUp className={cls} aria-hidden="true" />
  )
}

function resolveKey(rowKey, row, index) {
  if (typeof rowKey === 'function') return rowKey(row, index)
  if (typeof rowKey === 'string') return row[rowKey] ?? index
  return row.id ?? index
}

export default function Table({ columns = [], rows = [], sort = null, onSort, rowKey }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-neutral-200">
      <table className="min-w-full divide-y divide-neutral-200 text-left text-sm">
        <thead className="bg-neutral-50 text-sm font-medium text-neutral-600">
          <tr>
            {columns.map((col) => {
              const active = Boolean(sort) && sort.key === col.key
              return (
                <th
                  key={col.key}
                  scope="col"
                  aria-sort={ariaSortFor(col, sort)}
                  className="px-4 py-3 font-medium"
                >
                  {col.sortable ? (
                    <button
                      type="button"
                      onClick={() => onSort && onSort(col.key)}
                      className="inline-flex min-h-10 items-center gap-1 rounded-md font-medium text-neutral-600 hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-50"
                    >
                      {col.header}
                      <SortIcon active={active} dir={sort?.dir} />
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-200 bg-surface">
          {rows.map((row, index) => (
            <tr key={resolveKey(rowKey, row, index)} className="hover:bg-neutral-50">
              {columns.map((col) => (
                <td key={col.key} className="px-4 py-3 text-neutral-900">
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
