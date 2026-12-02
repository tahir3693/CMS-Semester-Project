import { useState } from 'react'
import DashboardCard from '../../components/DashboardCard'
import DataTable from '../../components/DataTable'
import ResourceState from '../../components/ResourceState'
import StatusBadge from '../../components/StatusBadge'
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
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-900">Complaints</h2>

      <DashboardCard title="Submit a complaint">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label htmlFor="complaint-description" className="mb-1 block text-sm font-medium text-gray-700">
              Description
            </label>
            <textarea
              id="complaint-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={MAX_LENGTH}
              rows={4}
              required
              className="w-full rounded border border-gray-300 p-2 text-sm"
            />
            <p className="mt-1 text-xs text-gray-500">
              {description.length}/{MAX_LENGTH}
            </p>
          </div>
          {submitError && (
            <div role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
              {submitError}
            </div>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="rounded bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Submit complaint'}
          </button>
        </form>
      </DashboardCard>

      <ResourceState loading={loading} error={error} onRetry={reload}>
        {data && (
          <DashboardCard title="Your complaints">
            <DataTable columns={columns} data={data} emptyMessage="You have not submitted any complaints." />
          </DashboardCard>
        )}
      </ResourceState>
    </div>
  )
}
