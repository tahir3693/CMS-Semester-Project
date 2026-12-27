import EmptyState from './ui/EmptyState'
import Table from './ui/Table'

export default function DataTable({ columns = [], data = [], emptyMessage = 'No data available.' }) {
  if (!data || data.length === 0) {
    return <EmptyState message={emptyMessage} />
  }
  return <Table columns={columns} rows={data} />
}
