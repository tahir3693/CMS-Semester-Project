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
      <dt className="text-xs uppercase text-neutral-600">{label}</dt>
      <dd className="text-sm text-neutral-900">{children ?? '-'}</dd>
    </div>
  )
}

function MessageBanner({ message }) {
  if (!message) return null
  return (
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
    <section
      aria-label="Application detail"
      className="space-y-4 rounded-xl border border-neutral-200 bg-white p-4 shadow-card sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-neutral-900">Application detail</h2>
        <Button variant="secondary" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>

      <MessageBanner message={message} />

      <ResourceState
        loading={loading && !data}
        error={data ? null : error}
        onRetry={reload}
        skeleton="form"
      >
        {data && (
          <>
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Student name">{data.student_full_name}</Field>
              <Field label="Roll number">{data.student_roll_number}</Field>
              <Field label="Program">{data.student_program}</Field>
              <Field label="Status">
                <StatusBadge status={data.status} />
              </Field>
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
              <div className="mt-4 flex flex-wrap items-end gap-2">
                {rejecting ? (
                  <>
                    <Input
                      type="text"
                      ariaLabel="Detail rejection reason"
                      placeholder="Reason"
                      maxLength={500}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="w-56"
                    />
                    <Button
                      variant="danger"
                      disabled={busy || !reason.trim()}
                      onClick={confirmReject}
                    >
                      Confirm reject (detail)
                    </Button>
                    <Button variant="secondary" disabled={busy} onClick={() => setRejecting(false)}>
                      Cancel reject
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      disabled={busy}
                      onClick={() => submit({ status: 'approved' }, 'Application approved.')}
                    >
                      Approve (detail)
                    </Button>
                    <Button variant="danger" disabled={busy} onClick={() => setRejecting(true)}>
                      Reject (detail)
                    </Button>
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
          <StatusBadge status={row.status} />
          {row.status === 'rejected' && row.rejection_reason && (
            <span className="block text-xs text-neutral-600">{row.rejection_reason}</span>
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
          className="text-primary-700 underline"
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
              <Input
                type="text"
                ariaLabel="Rejection reason"
                placeholder="Reason"
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-48"
              />
              <Button
                variant="danger"
                size="sm"
                disabled={busy || !reason.trim()}
                onClick={() => confirmReject(row.id)}
              >
                Confirm reject
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => {
                  setRejectingId(null)
                  setReason('')
                }}
              >
                Cancel
              </Button>
            </div>
          )
        }
        return (
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={busy}
              onClick={() => review(row.id, { status: 'approved' }, 'Application approved.')}
            >
              Approve
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={busy}
              onClick={() => {
                setRejectingId(row.id)
                setReason('')
                setMessage(null)
              }}
            >
              Reject
            </Button>
          </div>
        )
      },
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader title="Applications" />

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

      <MessageBanner message={message} />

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

      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="table">
        <DataTable columns={columns} data={rows} emptyMessage="No applications found." />
      </ResourceState>
    </div>
  )
}
