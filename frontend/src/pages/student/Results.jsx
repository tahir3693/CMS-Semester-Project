import DashboardCard from '../../components/DashboardCard'
import DataTable from '../../components/DataTable'
import ResourceState from '../../components/ResourceState'
import useApiResource from '../../hooks/useApiResource'

function formatPercent(value) {
  const n = Number(value)
  return `${Number.isFinite(n) ? n.toFixed(2) : '0.00'}%`
}

const columns = [
  { key: 'assessment_type', header: 'Assessment type' },
  { key: 'score', header: 'Score' },
  { key: 'max_score', header: 'Max score' },
]

export default function Results() {
  const { data, loading, error, reload } = useApiResource('/students/me/results')

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-900">Results</h2>
      <ResourceState loading={loading} error={error} onRetry={reload}>
        {data &&
          (data.courses.length === 0 ? (
            <DashboardCard>
              <p className="py-4 text-center text-sm text-gray-500">No results have been published yet.</p>
            </DashboardCard>
          ) : (
            data.courses.map((c) => (
              <DashboardCard key={c.course_id} title={`${c.course_code} - ${c.course_title}`}>
                <DataTable
                  columns={columns}
                  data={c.results.map((r, i) => ({ ...r, id: `${c.course_id}-${i}` }))}
                  emptyMessage="No results have been published yet."
                />
                <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-700">
                  <div>
                    <dt className="inline font-medium">Total: </dt>
                    <dd className="inline">
                      {c.total_score} / {c.total_max_score}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline font-medium">Percentage: </dt>
                    <dd className="inline">{formatPercent(c.percentage)}</dd>
                  </div>
                  <div>
                    <dt className="inline font-medium">Grade: </dt>
                    <dd className="inline">{c.grade}</dd>
                  </div>
                </dl>
              </DashboardCard>
            ))
          ))}
      </ResourceState>
    </div>
  )
}
