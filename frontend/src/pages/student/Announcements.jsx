import { Megaphone } from 'lucide-react'
import Card from '../../components/ui/Card'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import useApiResource from '../../hooks/useApiResource'

export default function Announcements() {
  const { data, loading, error, reload } = useApiResource('/students/me/announcements')

  return (
    <div className="space-y-6">
      <PageHeader title="Announcements" />
      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="list">
        {data &&
          (data.length === 0 ? (
            <Card>
              <div className="flex flex-col items-center py-4 text-center">
                <Megaphone className="h-10 w-10 text-neutral-400" aria-hidden="true" />
                <p className="mt-3 text-sm text-neutral-600">No announcements.</p>
              </div>
            </Card>
          ) : (
            <div className="space-y-4">
              {data.map((a) => (
                <Card key={a.id} title={a.title}>
                  <p className="whitespace-pre-line text-sm text-neutral-700">{a.body}</p>
                  <p className="mt-2 text-xs text-neutral-600">
                    {a.course_code ?? 'University'} · {new Date(a.created_at).toLocaleString()}
                  </p>
                </Card>
              ))}
            </div>
          ))}
      </ResourceState>
    </div>
  )
}
