import { Inbox } from 'lucide-react'
import Table from './ui/Table'

export default function DataTable({ columns = [], data = [], emptyMessage = 'No data available.' }) {
  if (!data || data.length === 0) {
    return (
      <div className="flex flex-col items-center py-4 text-center">
        <Inbox className="h-10 w-10 text-neutral-400" aria-hidden="true" />
        <p className="mt-3 text-sm text-neutral-600">{emptyMessage}</p>
      </div>
    )
  }
  return <Table columns={columns} rows={data} />
}
