import { useState } from 'react'
import DataTable from '../../components/DataTable'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import StatusBadge from '../../components/StatusBadge'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Input from '../../components/ui/Input'
import Select from '../../components/ui/Select'
import useApiResource from '../../hooks/useApiResource'
import api from '../../services/api'

const FILTERS = [
  { value: '', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'resolved', label: 'Resolved' },
]

function errorDetail(err) {
  const detail = err.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((d) => d.msg).join('; ')
  return 'Something went wrong. Please try again.'
}

export default function HostelComplaints() {
  const [statusFilter, setStatusFilter] = useState('')
  const url = statusFilter
    ? `/hostel/complaints?status=${encodeURIComponent(statusFilter)}`
    : '/hostel/complaints'
  const { data, loading, error, reload } = useApiResource(url)
  const { data: me } = useApiResource('/hostel/me')

  const [resolvingId, setResolvingId] = useState(null)
  const [note, setNote] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [message, setMessage] = useState(null) // { type: 'success' | 'error', text }

  async function patch(id, payload, successText) {
    setBusyId(id)
    setMessage(null)
    try {
      await api.patch(`/hostel/complaints/${id}`, payload)
      setMessage({ type: 'success', text: successText })
      setResolvingId(null)
      setNote('')
      reload()
    } catch (err) {
      // Form values (note, resolving state) are kept so the admin can correct and retry.
      setMessage({ type: 'error', text: errorDetail(err) })
    } finally {
      setBusyId(null)
    }
  }

  function confirmResolve(id) {
    const trimmed = note.trim()
    const payload = { status: 'resolved' }
    if (trimmed) payload.resolution_note = trimmed
    patch(id, payload, 'Complaint resolved.')
  }

  function changeFilter(value) {
    setStatusFilter(value)
    setResolvingId(null)
    setNote('')
  }

  const columns = [
    { key: 'student_full_name', header: 'Student' },
    { key: 'student_roll_number', header: 'Roll number' },
    {
      key: 'room',
      header: 'Room / bed',
      render: (row) => (row.room_number ? `${row.room_number} / ${row.bed_label ?? '-'}` : '-'),
    },
    { key: 'description', header: 'Description' },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <span>
          <StatusBadge status={row.status} />
          {row.status === 'resolved' && row.resolution_note && (
            <span className="block text-xs text-neutral-600">{row.resolution_note}</span>
          )}
        </span>
      ),
    },
    {
      key: 'assigned_to',
      header: 'Assigned to',
      render: (row) => row.assigned_to?.full_name ?? 'Unassigned',
    },
    {
      key: 'created_at',
      header: 'Created',
      render: (row) => new Date(row.created_at).toLocaleDateString(),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => {
        if (row.status === 'resolved') return null
        const busy = busyId === row.id
        if (resolvingId === row.id) {
          return (
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="text"
                ariaLabel="Resolution note"
                placeholder="Note (optional)"
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-48"
              />
              <Button size="sm" disabled={busy} onClick={() => confirmResolve(row.id)}>
                Confirm resolve
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => {
                  setResolvingId(null)
                  setNote('')
                }}
              >
                Cancel
              </Button>
            </div>
          )
        }
        const assignedToMe = me && row.assigned_to?.id === me.user_id
        return (
          <div className="flex flex-wrap gap-2">
            {assignedToMe ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => patch(row.id, { assigned_to_user_id: null }, 'Complaint unassigned.')}
              >
                Unassign
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy || !me}
                onClick={() =>
                  patch(row.id, { assigned_to_user_id: me.user_id }, 'Complaint assigned to you.')
                }
              >
                Assign to me
              </Button>
            )}
            {row.status === 'open' && (
              <Button
                size="sm"
                disabled={busy}
                onClick={() => patch(row.id, { status: 'in_progress' }, 'Complaint set to in progress.')}
              >
                Start progress
              </Button>
            )}
            <Button
              size="sm"
              disabled={busy}
              onClick={() => {
                setResolvingId(row.id)
                setNote('')
                setMessage(null)
              }}
            >
              Resolve
            </Button>
          </div>
        )
      },
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader title="Complaints" />

      <Card>
        <div className="max-w-xs">
          <Select label="Status" value={statusFilter} onChange={(e) => changeFilter(e.target.value)}>
            {FILTERS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </Select>
        </div>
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
        <DataTable columns={columns} data={data ?? []} emptyMessage="No complaints found." />
      </ResourceState>
    </div>
  )
}
