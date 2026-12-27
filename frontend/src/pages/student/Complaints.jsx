import { useState } from 'react'
import DataList from '../../components/DataList'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import StatusBadge from '../../components/StatusBadge'
import SubmitButton from '../../components/SubmitButton'
import Card from '../../components/ui/Card'
import Textarea from '../../components/ui/Textarea'
import { useToast } from '../../components/ui/Toast'
import useApiResource from '../../hooks/useApiResource'
import api from '../../services/api'
import { getErrorMessage } from '../../utils/errorMessage'

const MAX_LENGTH = 1000

function formatDate(value) {
  if (!value) return ''
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString()
}

const columns = [
  { key: 'description', header: 'Description', sortable: true },
  {
    key: 'status',
    header: 'Status',
    sortable: true,
    render: (r) => <StatusBadge status={r.status} />,
    searchValue: (r) => String(r.status ?? '').replace('_', ' '),
  },
  {
    key: 'created_at',
    header: 'Created',
    sortable: true,
    render: (r) => formatDate(r.created_at),
    sortValue: (r) => new Date(r.created_at).getTime() || 0,
    type: 'number',
  },
]

export default function Complaints() {
  const { data, loading, error, reload } = useApiResource('/students/me/complaints')
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const toast = useToast()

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
              columns={columns}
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
