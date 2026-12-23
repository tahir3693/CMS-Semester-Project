import { useState } from 'react'
import DataTable from '../../components/DataTable'
import ResourceState from '../../components/ResourceState'
import useApiResource from '../../hooks/useApiResource'
import api from '../../services/api'

function errorDetail(err) {
  const detail = err.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((d) => d.msg).join('; ')
  return 'Something went wrong. Please try again.'
}

export default function HostelAnnouncements() {
  const { data, loading, error, reload } = useApiResource('/hostel/announcements')

  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState(null) // { type: 'success' | 'error', text }

  async function submit(e) {
    e.preventDefault()
    setSubmitting(true)
    setMessage(null)
    try {
      await api.post('/hostel/announcements', { title, body })
      setTitle('')
      setBody('')
      setMessage({ type: 'success', text: 'Announcement posted.' })
      reload()
    } catch (err) {
      // Keep the form values so the admin can correct them.
      setMessage({ type: 'error', text: errorDetail(err) })
    } finally {
      setSubmitting(false)
    }
  }

  const columns = [
    { key: 'title', header: 'Title' },
    { key: 'body', header: 'Body' },
    {
      key: 'created_at',
      header: 'Posted',
      render: (row) => new Date(row.created_at).toLocaleString(),
    },
  ]

  return (
    <div>
      <h2 className="mb-4 text-xl font-semibold text-gray-900">Hostel Announcements</h2>

      <form onSubmit={submit} className="mb-6 space-y-3 rounded border p-4">
        <div>
          <label className="block text-sm text-gray-700" htmlFor="announcement-title">
            Title
          </label>
          <input
            id="announcement-title"
            type="text"
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded border px-2 py-1"
          />
        </div>
        <div>
          <label className="block text-sm text-gray-700" htmlFor="announcement-body">
            Body
          </label>
          <textarea
            id="announcement-body"
            rows={4}
            maxLength={5000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="w-full rounded border px-2 py-1"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="rounded bg-green-600 px-3 py-1 text-white hover:bg-green-700 disabled:opacity-50"
        >
          Post announcement
        </button>
      </form>

      {message && (
        <p
          role={message.type === 'error' ? 'alert' : 'status'}
          className={`mb-4 rounded border p-3 text-sm ${
            message.type === 'error'
              ? 'border-red-300 bg-red-50 text-red-800'
              : 'border-green-300 bg-green-50 text-green-800'
          }`}
        >
          {message.text}
        </p>
      )}

      <ResourceState loading={loading} error={error} onRetry={reload}>
        <DataTable columns={columns} data={data ?? []} emptyMessage="No announcements yet." />
      </ResourceState>
    </div>
  )
}
