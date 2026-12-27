import { ResponsiveContainer } from 'recharts'
import Card from '../ui/Card'
import EmptyState from '../EmptyState'

export default function ChartCard({
  title,
  data,
  summary,
  emptyTitle = 'data',
  height = 280,
  children,
}) {
  const isEmpty = !Array.isArray(data) || data.length === 0

  return (
    <Card>
      <h2 className="mb-4 break-words text-lg font-semibold text-neutral-900">{title}</h2>
      {isEmpty ? (
        <EmptyState itemName={emptyTitle} />
      ) : (
        <>
          <p className="sr-only">{summary}</p>
          <div aria-hidden="true">
            <ResponsiveContainer width="100%" height={height}>
              {children}
            </ResponsiveContainer>
          </div>
        </>
      )}
    </Card>
  )
}

