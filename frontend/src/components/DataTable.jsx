import { Inbox } from 'lucide-react'

export default function DataTable({ columns = [], data = [], emptyMessage = 'No data available.' }) {
  if (!data || data.length === 0) {
    return (
      <div className="flex flex-col items-center py-4 text-center">
        <Inbox className="h-10 w-10 text-neutral-400" aria-hidden="true" />
        <p className="mt-3 text-sm text-neutral-600">{emptyMessage}</p>
      </div>
    )
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-neutral-200">
      <table className="min-w-full divide-y divide-neutral-200 text-left text-sm">
        <thead className="bg-neutral-50 text-sm font-medium text-neutral-600">
          <tr>
            {columns.map((col) => (
              <th key={col.key} scope="col" className="px-4 py-3 font-medium">
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-200 bg-white">
          {data.map((row, index) => (
            <tr key={row.id ?? index} className="hover:bg-neutral-50">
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
