import { useState } from 'react'
import DataTable from '../../components/DataTable'
import ResourceState from '../../components/ResourceState'
import useApiResource from '../../hooks/useApiResource'
import api from '../../services/api'

const FILTERS = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
]

function errorDetail(err) {
  const detail = err.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((d) => d.msg).join('; ')
  return 'Something went wrong. Please try again.'
}

function Field({ label, children }) {
  return (
    <div>
      <dt className="text-xs uppercase text-gray-500">{label}</dt>
      <dd className="text-sm text-gray-900">{children ?? '-'}</dd>
    </div>
  )
}

function ApplicationDetail({ id, onChanged, onClose }) {
  const { data, loading, error, reload } = useApiResource(`/hostel/applications/${id}`)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)

  async function submit(payload, successText) {
    setBusy(true)
    setMessage(null)
    try {
      await api.patch(`/hostel/applications/${id}`, payload)
      setMessage({ type: 'success', text: successText })
      setRejecting(false)
      setReason('')
      reload()
      onChanged()
    } catch (err) {
      // Keep the reason text so the admin can correct and retry.
      setMessage({ type: 'error', text: errorDetail(err) })
    } finally {
      setBusy(false)
    }
  }

  function confirmReject() {
    const trimmed = reason.trim()
    if (!trimmed) return
    submit({ status: 'rejected', rejection_reason: trimmed }, 'Application rejected.')
  }

  const alloc = data?.allocation

  return (
    <section aria-label="Application detail" className="mb-6 rounded border bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900">Application detail</h3>
        <button type="button" onClick={onClose} className="rounded border px-3 py-1 hover:bg-gray-50">
          Close
        </button>
      </div>

      {message && (
        <p
          role={message.type === 'error' ? 'alert' : 'status'}
          className={`mb-3 rounded border p-3 text-sm ${
            message.type === 'error'
              ? 'border-red-300 bg-red-50 text-red-800'
              : 'border-green-300 bg-green-50 text-green-800'
          }`}
        >
          {message.text}
        </p>
      )}

      <ResourceState loading={loading && !data} error={data ? null : error} onRetry={reload}>
        {data && (
          <>
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Student name">{data.student_full_name}</Field>
              <Field label="Roll number">{data.student_roll_number}</Field>
              <Field label="Program">{data.student_program}</Field>
              <Field label="Status">{data.status}</Field>
              <Field label="Submitted">{new Date(data.submitted_at).toLocaleString()}</Field>
              <Field label="Preferred room type">{data.preferred_room_type}</Field>
              <Field label="Special requirements">{data.special_requirements}</Field>
              <Field label="Rejection reason">{data.rejection_reason}</Field>
              <Field label="Allocation">
                {alloc
                  ? `${alloc.room_building} / Room ${alloc.room_number} / Bed ${alloc.bed_label}`
                  : 'Not allocated'}
              </Field>
            </dl>

            {data.status === 'pending' && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {rejecting ? (
                  <>
                    <input
                      type="text"
                      aria-label="Detail rejection reason"
                      placeholder="Reason"
                      maxLength={500}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="rounded border px-2 py-1 text-sm"
                    />
                    <button
                      type="button"
                      disabled={busy || !reason.trim()}
                      onClick={confirmReject}
                      className="rounded bg-red-600 px-3 py-1 text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      Confirm reject (detail)
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setRejecting(false)}
                      className="rounded border px-3 py-1 hover:bg-gray-50"
                    >
                      Cancel reject
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => submit({ status: 'approved' }, 'Application approved.')}
                      className="rounded bg-green-600 px-3 py-1 text-white hover:bg-green-700 disabled:opacity-50"
                    >
                      Approve (detail)
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setRejecting(true)}
                      className="rounded bg-red-600 px-3 py-1 text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      Reject (detail)
                    </button>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </ResourceState>
    </section>
  )
}

export default function Applications() {
  const [statusFilter, setStatusFilter] = useState('')
  const url = statusFilter
    ? `/hostel/applications?status=${encodeURIComponent(statusFilter)}`
    : '/hostel/applications'
  const { data, loading, error, reload } = useApiResource(url)

  const [updated, setUpdated] = useState({}) // id -> row returned by PATCH
  const [rejectingId, setRejectingId] = useState(null)
  const [reason, setReason] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [selectedId, setSelectedId] = useState(null)
  const [message, setMessage] = useState(null) // { type: 'success' | 'error', text }

  const rows = (data ?? []).map((row) => updated[row.id] ?? row)

  async function review(id, payload, successText) {
    setBusyId(id)
    setMessage(null)
    try {
      const res = await api.patch(`/hostel/applications/${id}`, payload)
      setUpdated((prev) => ({ ...prev, [id]: res.data }))
      setMessage({ type: 'success', text: successText })
      setRejectingId(null)
      setReason('')
    } catch (err) {
      setMessage({ type: 'error', text: errorDetail(err) })
    } finally {
      setBusyId(null)
    }
  }

  function confirmReject(id) {
    const trimmed = reason.trim()
    if (!trimmed) return
    review(id, { status: 'rejected', rejection_reason: trimmed }, 'Application rejected.')
  }

  function changeFilter(value) {
    setStatusFilter(value)
    setUpdated({})
    setRejectingId(null)
    setReason('')
  }

  const columns = [
    { key: 'student_full_name', header: 'Name' },
    { key: 'student_roll_number', header: 'Roll number' },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <span>
          {row.status}
          {row.status === 'rejected' && row.rejection_reason && (
            <span className="block text-xs text-gray-500">{row.rejection_reason}</span>
          )}
        </span>
      ),
    },
    {
      key: 'submitted_at',
      header: 'Submitted',
      render: (row) => new Date(row.submitted_at).toLocaleDateString(),
    },
    {
      key: 'view',
      header: 'Detail',
      render: (row) => (
        <a
          href={`#application-${row.id}`}
          onClick={(e) => {
            e.preventDefault()
            setSelectedId(row.id)
          }}
          className="text-blue-700 underline"
        >
          View
        </a>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => {
        if (row.status !== 'pending') return null
        const busy = busyId === row.id
        if (rejectingId === row.id) {
          return (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                aria-label="Rejection reason"
                placeholder="Reason"
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="rounded border px-2 py-1 text-sm"
              />
              <button
                type="button"
                disabled={busy || !reason.trim()}
                onClick={() => confirmReject(row.id)}
                className="rounded bg-red-600 px-3 py-1 text-white hover:bg-red-700 disabled:opacity-50"
              >
                Confirm reject
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setRejectingId(null)
                  setReason('')
                }}
                className="rounded border px-3 py-1 hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          )
        }
        return (
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => review(row.id, { status: 'approved' }, 'Application approved.')}
              className="rounded bg-green-600 px-3 py-1 text-white hover:bg-green-700 disabled:opacity-50"
            >
              Approve
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setRejectingId(row.id)
                setReason('')
                setMessage(null)
              }}
              className="rounded bg-red-600 px-3 py-1 text-white hover:bg-red-700 disabled:opacity-50"
            >
              Reject
            </button>
          </div>
        )
      },
    },
  ]

  return (
    <div>
      <h2 className="mb-4 text-xl font-semibold text-gray-900">Hostel Applications</h2>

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

      {selectedId !== null && (
        <ApplicationDetail
          key={selectedId}
          id={selectedId}
          onChanged={() => {
            setUpdated({})
            reload()
          }}
          onClose={() => setSelectedId(null)}
        />
      )}

      <ResourceState loading={loading} error={error} onRetry={reload}>
        <DataTable columns={columns} data={rows} emptyMessage="No applications found." />
      </ResourceState>
    </div>
  )
}
