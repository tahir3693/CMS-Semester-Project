import { useState } from 'react'
import DataTable from '../../components/DataTable'
import ResourceState from '../../components/ResourceState'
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
          {row.status}
          {row.status === 'resolved' && row.resolution_note && (
            <span className="block text-xs text-gray-500">{row.resolution_note}</span>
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
              <input
                type="text"
                aria-label="Resolution note"
                placeholder="Note (optional)"
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="rounded border px-2 py-1 text-sm"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => confirmResolve(row.id)}
                className="rounded bg-green-600 px-3 py-1 text-white hover:bg-green-700 disabled:opacity-50"
              >
                Confirm resolve
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setResolvingId(null)
                  setNote('')
                }}
                className="rounded border px-3 py-1 hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          )
        }
        const assignedToMe = me && row.assigned_to?.id === me.user_id
        return (
          <div className="flex flex-wrap gap-2">
            {assignedToMe ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => patch(row.id, { assigned_to_user_id: null }, 'Complaint unassigned.')}
                className="rounded border px-3 py-1 hover:bg-gray-50 disabled:opacity-50"
              >
                Unassign
              </button>
            ) : (
              <button
                type="button"
                disabled={busy || !me}
                onClick={() =>
                  patch(row.id, { assigned_to_user_id: me.user_id }, 'Complaint assigned to you.')
                }
                className="rounded border px-3 py-1 hover:bg-gray-50 disabled:opacity-50"
              >
                Assign to me
              </button>
            )}
            {row.status === 'open' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => patch(row.id, { status: 'in_progress' }, 'Complaint set to in progress.')}
                className="rounded bg-blue-600 px-3 py-1 text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Start progress
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setResolvingId(row.id)
                setNote('')
                setMessage(null)
              }}
              className="rounded bg-green-600 px-3 py-1 text-white hover:bg-green-700 disabled:opacity-50"
            >
              Resolve
            </button>
          </div>
        )
      },
    },
  ]

  return (
    <div>
      <h2 className="mb-4 text-xl font-semibold text-gray-900">Hostel Complaints</h2>

      <div className="mb-4">
        <label className="text-sm text-gray-700">
          Status{' '}
          <select
            value={statusFilter}
            onChange={(e) => changeFilter(e.target.value)}
            className="rounded border px-2 py-1"
          >
            {FILTERS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
      </div>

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
        <DataTable columns={columns} data={data ?? []} emptyMessage="No complaints found." />
      </ResourceState>
    </div>
  )
}
