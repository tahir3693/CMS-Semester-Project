import { useState } from 'react'
import DataTable from '../../components/DataTable'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import StatusBadge from '../../components/StatusBadge'
import SubmitButton from '../../components/SubmitButton'
import Card from '../../components/ui/Card'
import Textarea from '../../components/ui/Textarea'
import useApiResource from '../../hooks/useApiResource'
import api from '../../services/api'

const MAX_LENGTH = 1000

function formatDate(value) {
  if (!value) return ''
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString()
}

const columns = [
  { key: 'description', header: 'Description' },
  { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
  { key: 'created_at', header: 'Created', render: (r) => formatDate(r.created_at) },
]

function errorMessage(err) {
  const detail = err?.response?.data?.detail
  if (typeof detail === 'string' && detail) return detail
  if (Array.isArray(detail) && detail.length > 0) {
    return detail.map((d) => d?.msg).filter(Boolean).join('; ') || 'Could not submit the complaint.'
  }
  return 'Could not submit the complaint. Please try again.'
}

export default function Complaints() {
  const { data, loading, error, reload } = useApiResource('/students/me/complaints')
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setSubmitError('')
    try {
      await api.post('/students/me/complaints', { description })
      setDescription('')
      reload()
    } catch (err) {
      setSubmitError(errorMessage(err))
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
            error={submitError || undefined}
          />
          <SubmitButton pending={submitting} pendingLabel="Submitting...">
            Submit complaint
          </SubmitButton>
        </form>
      </Card>
      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="table">
        {data && (
          <Card title="Your complaints">
            <DataTable columns={columns} data={data} emptyMessage="You have not submitted any complaints." />
          </Card>
        )}
      </ResourceState>
    </div>
  )
}
