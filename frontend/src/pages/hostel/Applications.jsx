import { useState } from 'react'
import DataList from '../../components/DataList'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import StatusBadge from '../../components/StatusBadge'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Input from '../../components/ui/Input'
import Modal from '../../components/ui/Modal'
import Select from '../../components/ui/Select'
import { useToast } from '../../components/ui/Toast'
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

function ApplicationDetail({ id, onChanged, onClose }) {
  const toast = useToast()
  const { data, loading, error, reload } = useApiResource(`/hostel/applications/${id}`)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(payload, successText) {
    setBusy(true)
    try {
      await api.patch(`/hostel/applications/${id}`, payload)
      toast.success(successText)
      setRejecting(false)
      setReason('')
      reload()
      onChanged()
    } catch (err) {
      // Keep the reason text so the admin can correct and retry.
      toast.error(errorDetail(err))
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
  const canReview = data?.status === 'pending'

  const footer = canReview ? (
    rejecting ? (
      <>
        <Button variant="secondary" disabled={busy} onClick={() => setRejecting(false)}>
          Cancel reject
        </Button>
        <Button variant="danger" disabled={busy || !reason.trim()} onClick={confirmReject}>
          Confirm reject (detail)
        </Button>
      </>
    ) : (
      <>
        <Button disabled={busy} onClick={() => submit({ status: 'approved' }, 'Application approved.')}>
          Approve (detail)
        </Button>
        <Button variant="danger" disabled={busy} onClick={() => setRejecting(true)}>
          Reject (detail)
        </Button>
      </>
    )
  ) : null

  return (
    <Modal open onClose={onClose} title="Application detail" size="lg" footer={footer}>
      <ResourceState
        loading={loading && !data}
        error={data ? null : error}
        onRetry={reload}
        skeleton="form"
      >
        {data && (
          <div className="space-y-4">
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
            {canReview && rejecting && (
              <Input
                type="text"
                ariaLabel="Detail rejection reason"
                placeholder="Reason"
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            )}
          </div>
        )}
      </ResourceState>
    </Modal>
  )
}

export default function Applications() {
  const toast = useToast()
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

  const rows = (data ?? []).map((row) => updated[row.id] ?? row)
  const rejectingRow = rows.find((row) => row.id === rejectingId)

  async function review(id, payload, successText) {
    setBusyId(id)
    try {
      const res = await api.patch(`/hostel/applications/${id}`, payload)
      setUpdated((prev) => ({ ...prev, [id]: res.data }))
      toast.success(successText)
      setRejectingId(null)
      setReason('')
    } catch (err) {
      // The reject dialog stays open with its reason so the admin can retry.
      toast.error(errorDetail(err))
    } finally {
      setBusyId(null)
    }
  }

  function confirmReject(id) {
    const trimmed = reason.trim()
    if (!trimmed) return
    review(id, { status: 'rejected', rejection_reason: trimmed }, 'Application rejected.')
  }

  function closeReject() {
    setRejectingId(null)
    setReason('')
  }

  function changeFilter(value) {
    setStatusFilter(value)
    setUpdated({})
    setRejectingId(null)
    setReason('')
  }

  const columns = [
    { key: 'student_full_name', header: 'Name', sortable: true },
    { key: 'student_roll_number', header: 'Roll number', sortable: true },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (row) => (
        <span>
          <StatusBadge status={row.status} />
          {row.status === 'rejected' && row.rejection_reason && (
            <span className="block text-xs text-neutral-600">{row.rejection_reason}</span>
          )}
        </span>
      ),
      searchValue: (row) => `${row.status} ${row.rejection_reason ?? ''}`,
    },
    {
      key: 'submitted_at',
      header: 'Submitted',
      sortable: true,
      render: (row) => new Date(row.submitted_at).toLocaleDateString(),
    },
    {
      key: 'view',
      header: 'Detail',
      searchable: false,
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
      searchable: false,
      render: (row) => {
        if (row.status !== 'pending') return null
        const busy = busyId === row.id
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

      <Modal
        open={Boolean(rejectingRow)}
        onClose={closeReject}
        title="Reject application"
        size="sm"
        footer={
          rejectingRow && (
            <>
              <Button variant="secondary" disabled={busyId === rejectingRow.id} onClick={closeReject}>
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={busyId === rejectingRow.id || !reason.trim()}
                onClick={() => confirmReject(rejectingRow.id)}
              >
                Confirm reject
              </Button>
            </>
          )
        }
      >
        {rejectingRow && (
          <div className="space-y-3">
            <p className="text-sm">
              Reject the application from {rejectingRow.student_full_name} (
              {rejectingRow.student_roll_number}). Give a reason.
            </p>
            <Input
              type="text"
              ariaLabel="Rejection reason"
              placeholder="Reason"
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        )}
      </Modal>

      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="table">
        <DataList
          columns={columns}
          data={rows}
          emptyMessage="No applications found."
          searchLabel="Search applications"
          getRowKey={(row) => row.id}
        />
      </ResourceState>
    </div>
  )
}
