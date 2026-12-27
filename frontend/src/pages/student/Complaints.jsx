import { useMemo, useState } from 'react'
import DataList from '../../components/DataList'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import StatusBadge from '../../components/StatusBadge'
import ToneBadge from '../../components/ToneBadge'
import SubmitButton from '../../components/SubmitButton'
import Card from '../../components/ui/Card'
import Textarea from '../../components/ui/Textarea'
import { useToast } from '../../components/ui/Toast'
import useApiResource from '../../hooks/useApiResource'
import api from '../../services/api'
import { getErrorMessage } from '../../utils/errorMessage'
import { formatLabel } from '../../utils/formatLabel'
import { formatDate } from '../../utils/formatNumber'

const MAX_LENGTH = 1000

const columns = [
  {
    key: 'description',
    header: 'Description',
    sortable: true,
    render: (r) => <span className="whitespace-pre-line break-words">{r.description}</span>,
  },
  {
    key: 'priority',
    header: 'Priority',
    sortable: true,
    render: (r) => (r.priority ? <ToneBadge kind="priority" value={r.priority} /> : formatLabel(null)),
    searchValue: (r) => formatLabel(r.priority),
    sortValue: (r) => formatLabel(r.priority),
  },
  {
    key: 'status',
    header: 'Status',
    sortable: true,
    render: (r) => <StatusBadge status={r.status} />,
    searchValue: (r) => formatLabel(r.status),
    sortValue: (r) => formatLabel(r.status),
  },
  {
    key: 'created_at',
    header: 'Created',
    sortable: true,
    render: (r) => <span className="whitespace-nowrap">{formatDate(r.created_at)}</span>,
    searchValue: (r) => formatDate(r.created_at),
    sortValue: (r) => new Date(r.created_at).getTime() || 0,
  },
]
export default function Complaints() {
  const { data, loading, error, reload } = useApiResource('/students/me/complaints')
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const toast = useToast()
  const visibleColumns = useMemo(
    () => (data?.some((r) => r.priority) ? columns : columns.filter((c) => c.key !== 'priority')),
    [data],
  )

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting) return
    setSubmitting(true)
    try {
      await api.post('/students/me/complaints', { description })
      setDescription('')
      toast.success('Complaint submitted.')
      reload()
    } catch (err) {
      toast.error(getErrorMessage(err).message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Complaints" />
      <Card title="Submit a complaint">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Textarea
            id="complaint-description"
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={MAX_LENGTH}
            rows={4}
            required
            hint={`${description.length}/${MAX_LENGTH}`}
          />
          <SubmitButton pending={submitting} pendingLabel="Submitting...">
            Submit complaint
          </SubmitButton>
        </form>
      </Card>
      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="table">
        {data && (
          <Card title="Your complaints">
            <DataList
              columns={visibleColumns}
              data={data}
              emptyMessage="You have not submitted any complaints."
              searchLabel="Search complaints"
            />
          </Card>
        )}
      </ResourceState>
    </div>
  )
}
