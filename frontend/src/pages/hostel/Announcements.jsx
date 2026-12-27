import { useState } from 'react'
import DataList from '../../components/DataList'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import SubmitButton from '../../components/SubmitButton'
import Card from '../../components/ui/Card'
import Input from '../../components/ui/Input'
import Textarea from '../../components/ui/Textarea'
import { useToast } from '../../components/ui/Toast'
import useApiResource from '../../hooks/useApiResource'
import api from '../../services/api'
import { formatLabel } from '../../utils/formatLabel'
import { formatDateTime } from '../../utils/formatNumber'

function errorDetail(err) {
  const detail = err.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((d) => d.msg).join('; ')
  return 'Something went wrong. Please try again.'
}

export default function HostelAnnouncements() {
  const toast = useToast()
  const { data, loading, error, reload } = useApiResource('/hostel/announcements')

  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setSubmitting(true)
    try {
      await api.post('/hostel/announcements', { title, body })
      setTitle('')
      setBody('')
      toast.success('Announcement posted.')
      reload()
    } catch (err) {
      // Keep the form values so the admin can correct them.
      toast.error(errorDetail(err))
    } finally {
      setSubmitting(false)
    }
  }

  const columns = [
    {
      key: 'title',
      header: formatLabel('Title'),
      render: (row) => <span className="block min-w-0 break-words font-medium">{row.title}</span>,
    },
    {
      key: 'body',
      header: formatLabel('Body'),
      render: (row) => (
        <span className="block min-w-0 max-w-xl whitespace-pre-line break-words">{row.body}</span>
      ),
    },
    {
      key: 'created_at',
      header: formatLabel('Posted'),
      sortable: true,
      render: (row) => formatDateTime(row.created_at),
      searchable: false,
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

      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="table">
        <DataList
          columns={columns}
          data={data ?? []}
          emptyMessage="No announcements yet."
          searchLabel="Search announcements"
          getRowKey={(row) => row.id}
        />
      </ResourceState>
    </div>
  )
}
