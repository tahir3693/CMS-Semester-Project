import { useState } from 'react'
import DataTable from '../../components/DataTable'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import SubmitButton from '../../components/SubmitButton'
import Card from '../../components/ui/Card'
import Input from '../../components/ui/Input'
import Textarea from '../../components/ui/Textarea'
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
    <div className="space-y-6">
      <PageHeader title="Announcements" />

      <Card>
        <form onSubmit={submit} className="space-y-4">
          <Input
            id="announcement-title"
            label="Title"
            type="text"
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Textarea
            id="announcement-body"
            label="Body"
            rows={4}
            maxLength={5000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <SubmitButton pending={submitting} pendingLabel="Posting...">
            Post announcement
          </SubmitButton>
        </form>
      </Card>

      {message && (
        <p
          role={message.type === 'error' ? 'alert' : 'status'}
          className={`rounded-lg border p-3 text-sm ${
            message.type === 'error'
              ? 'border-danger-600 bg-danger-50 text-danger-800'
              : 'border-success-600 bg-success-50 text-success-800'
          }`}
        >
          {message.text}
        </p>
      )}

      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="table">
        <DataTable columns={columns} data={data ?? []} emptyMessage="No announcements yet." />
      </ResourceState>
    </div>
  )
}
