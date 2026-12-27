import StatusBadge from './StatusBadge'
import { cellTitle, defaultCellValue, headerLabel, isNumericColumn } from '../utils/tableDisplay'

/** Value of one cell: custom render, a StatusBadge for status columns, or the raw value ('—' when empty). */
export function renderCell(column, row) {
  if (typeof column.render === 'function') return column.render(row)
  if (column.type === 'status') return <StatusBadge status={row?.[column.key]} />
  return defaultCellValue(row?.[column.key])
}

function resolveKey(rowKey, row, index) {
  if (typeof rowKey === 'function') return rowKey(row, index)
  if (typeof rowKey === 'string') return row?.[rowKey] ?? index
  return row?.id ?? index
}

/** Stacked card presentation of rows for Mobile_Width. Each column is a labelled line. */
export default function CardList({ columns = [], rows = [], rowKey }) {
  const numeric = columns.map((column) => isNumericColumn(column, rows))
  return (
    <ul className="space-y-3">
      {rows.map((row, index) => (
        <li
          key={resolveKey(rowKey, row, index)}
          className="min-w-0 rounded-xl border border-neutral-200 bg-surface p-4"
        >
          <dl className="space-y-2">
            {columns.map((column, colIndex) => (
              <div key={column.key} className="flex items-start justify-between gap-4 text-sm">
                <dt className="shrink-0 font-medium text-neutral-600">
                  {headerLabel(column.mobileLabel ?? column.header)}
                </dt>
                <dd
                  className={`min-w-0 break-words text-right text-neutral-900 ${
                    numeric[colIndex] ? 'tabular-nums' : ''
                  }`.trim()}
                  title={column.render ? undefined : cellTitle(row?.[column.key])}
                >
                  {renderCell(column, row)}
                </dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  )
}
