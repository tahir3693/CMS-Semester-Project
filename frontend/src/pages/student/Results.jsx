import { FileX } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import DataList from '../../components/DataList'
import ResourceState from '../../components/ResourceState'
import Card from '../../components/ui/Card'
import ToneBadge from '../../components/ToneBadge'
import ScoreCell from './ScoreCell'
import { formatDate, formatScore } from '../../utils/formatNumber'
import { formatLabel } from '../../utils/formatLabel'
import useApiResource from '../../hooks/useApiResource'
import ChartCard from '../../components/charts/ChartCard'
import MarksChart from '../../components/charts/MarksChart'
import { summarizeSeries } from '../../utils/chartData'

const columns = [
  {
    key: 'assessment_type',
    header: 'Assessment type',
    sortable: true,
    render: (r) => formatLabel(r.assessment_type),
    searchValue: (r) => formatLabel(r.assessment_type),
    sortValue: (r) => formatLabel(r.assessment_type),
  },
  {
    key: 'score',
    header: 'Score',
    sortable: true,
    align: 'right',
    type: 'number',
    render: (r) => <ScoreCell score={r.score} max={r.max_score} />,
    searchValue: (r) => formatScore(r.score, r.max_score),
    sortValue: (r) => Number(r.score),
  },
  {
    key: 'published_at',
    header: 'Published',
    sortable: true,
    render: (r) => formatDate(r.published_at),
    searchValue: (r) => formatDate(r.published_at),
    sortValue: (r) => new Date(r.published_at).getTime() || 0,
  },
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
                <dl className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-neutral-700">
                  <div className="flex items-center gap-2">
                    <dt className="font-medium">Total:</dt>
                    <dd className="tabular-nums">{formatScore(c.total_score, c.total_max_score)}</dd>
                  </div>
                  <div className="flex items-center gap-2">
                    <dt className="font-medium">Percentage:</dt>
                    <dd>
                      <ToneBadge kind="score" value={c.percentage} />
                    </dd>
                  </div>
                  <div className="flex items-center gap-2">
                    <dt className="font-medium">Grade:</dt>
                    <dd>
                      <ToneBadge kind="grade" value={c.grade} />
                    </dd>
                  </div>
                </dl>
              </Card>
            ))
          ))}
      </ResourceState>
    </div>
  )
}
