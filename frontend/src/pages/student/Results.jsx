import { FileX } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import DataList from '../../components/DataList'
import ResourceState from '../../components/ResourceState'
import Card from '../../components/ui/Card'
import useApiResource from '../../hooks/useApiResource'
import ChartCard from '../../components/charts/ChartCard'
import MarksChart from '../../components/charts/MarksChart'
import { summarizeSeries } from '../../utils/chartData'

function formatPercent(value) {
  const n = Number(value)
  return `${Number.isFinite(n) ? n.toFixed(2) : '0.00'}%`
}

const columns = [
  { key: 'assessment_type', header: 'Assessment type', sortable: true },
  { key: 'score', header: 'Score', sortable: true, type: 'number' },
  { key: 'max_score', header: 'Max score', sortable: true, type: 'number' },
]

export default function Results() {
  const { data, loading, error, reload } = useApiResource('/students/me/results')

  const chartRows = data
    ? data.courses
        .map((c) => ({ course_code: c.course_code, percentage: Number(c.percentage) }))
        .filter((r) => Number.isFinite(r.percentage))
    : []

  return (
    <div className="space-y-6">
      <PageHeader title="Results" />
      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="list">
        {data && chartRows.length > 0 && (
          <ChartCard
            title="Percentage by course"
            data={chartRows}
            summary={summarizeSeries(chartRows.map((r) => ({ label: r.course_code, value: r.percentage })))}
            emptyTitle="results"
          >
            <MarksChart rows={chartRows} labelKey="course_code" series={[{ key: 'percentage', name: 'Percentage' }]} />
          </ChartCard>
        )}
        {data &&
          (data.courses.length === 0 ? (
            <Card>
              <div className="flex flex-col items-center py-4 text-center">
                <FileX className="h-10 w-10 text-neutral-400" aria-hidden="true" />
                <p className="mt-3 text-sm text-neutral-600">No results have been published yet.</p>
              </div>
            </Card>
          ) : (
            data.courses.map((c) => (
              <Card key={c.course_id} title={`${c.course_code} - ${c.course_title}`}>
                <DataList
                  columns={columns}
                  data={c.results.map((r, i) => ({ ...r, id: `${c.course_id}-${i}` }))}
                  emptyMessage="No results have been published yet."
                  searchLabel={`Search ${c.course_code} results`}
                  searchable={false}
                />
                <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-neutral-700">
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
              </Card>
            ))
          ))}
      </ResourceState>
    </div>
  )
}
