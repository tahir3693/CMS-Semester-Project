import DashboardCard from '../../components/DashboardCard'
import ResourceState from '../../components/ResourceState'
import useApiResource from '../../hooks/useApiResource'

export default function Announcements() {
  const { data, loading, error, reload } = useApiResource('/students/me/announcements')

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-900">Announcements</h2>
      <ResourceState loading={loading} error={error} onRetry={reload}>
        {data &&
          (data.length === 0 ? (
            <DashboardCard>
              <p className="py-4 text-center text-sm text-gray-500">No announcements.</p>
            </DashboardCard>
          ) : (
            data.map((a) => (
              <DashboardCard key={a.id} title={a.title}>
                <p className="text-sm text-gray-700 whitespace-pre-line">{a.body}</p>
                <p className="mt-2 text-xs text-gray-500">
                  {a.course_code ?? 'University'} · {new Date(a.created_at).toLocaleString()}
                </p>
              </DashboardCard>
            ))
          ))}
      </ResourceState>
    </div>
  )
}
