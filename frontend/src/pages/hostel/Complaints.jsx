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
import { EMPTY_LABEL, formatLabel } from '../../utils/formatLabel'
import { formatDate } from '../../utils/formatNumber'
import { isComplaintOverdue } from './overdue'

const FILTERS = [
  { value: '', label: formatLabel('all') },
  { value: 'open', label: formatLabel('open') },
  { value: 'in_progress', label: formatLabel('in_progress') },
  { value: 'resolved', label: formatLabel('resolved') },
]

function errorDetail(err) {
  const detail = err.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((d) => d.msg).join('; ')
  return 'Something went wrong. Please try again.'
}

export default function HostelComplaints() {
  const toast = useToast()
  const [statusFilter, setStatusFilter] = useState('')
  const url = statusFilter
    ? `/hostel/complaints?status=${encodeURIComponent(statusFilter)}`
    : '/hostel/complaints'
  const { data, loading, error, reload } = useApiResource(url)
  const { data: me } = useApiResource('/hostel/me')

  const [resolvingId, setResolvingId] = useState(null)
  const [note, setNote] = useState('')
  const [busyId, setBusyId] = useState(null)

  const rows = data ?? []
  const resolvingRow = rows.find((row) => row.id === resolvingId)

  async function patch(id, payload, successText) {
    setBusyId(id)
    try {
      await api.patch(`/hostel/complaints/${id}`, payload)
      toast.success(successText)
      setResolvingId(null)
      setNote('')
      reload()
    } catch (err) {
      // Note and resolve dialog are kept so the admin can correct and retry.
      toast.error(errorDetail(err))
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

  function closeResolve() {
    setResolvingId(null)
    setNote('')
  }

  function changeFilter(value) {
    setStatusFilter(value)
    closeResolve()
  }

  const columns = [
    { key: 'student_full_name', header: formatLabel('Student'), sortable: true },
    { key: 'student_roll_number', header: formatLabel('Roll number'), sortable: true },
    {
      key: 'room',
      header: formatLabel('Room / bed'),
      render: (row) => (row.room_number ? `${row.room_number} / ${row.bed_label ?? EMPTY_LABEL}` : EMPTY_LABEL),
      searchValue: (row) => `${row.room_number ?? ''} ${row.bed_label ?? ''}`,
    },
    {
      key: 'description',
      header: formatLabel('Description'),
      render: (row) => <span className="block min-w-0 max-w-md break-words">{row.description}</span>,
    },
    {
      key: 'status',
      header: formatLabel('Status'),
      sortable: true,
      render: (row) => (
        <span className="block min-w-0">
          <span className="inline-flex flex-wrap items-center gap-1">
            <StatusBadge status={row.status} />
            {isComplaintOverdue(row) && <StatusBadge status="overdue" />}
          </span>
          {row.status === 'resolved' && row.resolution_note && (
            <span className="block break-words text-xs text-neutral-600">{row.resolution_note}</span>
          )}
        </span>
      ),
      searchValue: (row) => `${row.status} ${row.resolution_note ?? ''}`,
    },
    {
      key: 'assigned_to',
      header: formatLabel('Assigned to'),
      render: (row) => row.assigned_to?.full_name ?? 'Unassigned',
      searchValue: (row) => row.assigned_to?.full_name ?? 'Unassigned',
    },
    {
      key: 'created_at',
      header: formatLabel('Created'),
      sortable: true,
      render: (row) => formatDate(row.created_at),
    },
    {
      key: 'actions',
      header: formatLabel('Actions'),
      searchable: false,
      render: (row) => {
        if (row.status === 'resolved') return null
        const busy = busyId === row.id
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

      <Modal
        open={Boolean(resolvingRow)}
        onClose={closeResolve}
        title="Resolve complaint"
        size="sm"
        footer={
          resolvingRow && (
            <>
              <Button variant="secondary" disabled={busyId === resolvingRow.id} onClick={closeResolve}>
                Cancel
              </Button>
              <Button disabled={busyId === resolvingRow.id} onClick={() => confirmResolve(resolvingRow.id)}>
                Confirm resolve
              </Button>
            </>
          )
        }
      >
        {resolvingRow && (
          <div className="space-y-3">
            <p className="text-sm">
              Resolve the complaint from {resolvingRow.student_full_name}. A note is optional.
            </p>
            <Input
              type="text"
              ariaLabel="Resolution note"
              placeholder="Note (optional)"
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        )}
      </Modal>

      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="table">
        <DataList
          columns={columns}
          data={rows}
          emptyMessage="No complaints found."
          searchLabel="Search complaints"
          getRowKey={(row) => row.id}
        />
      </ResourceState>
    </div>
  )
}
