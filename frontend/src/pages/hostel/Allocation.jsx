import { useState } from 'react'
import DataTable from '../../components/DataTable'
import ResourceState from '../../components/ResourceState'
import SubmitButton from '../../components/SubmitButton'
import useApiResource from '../../hooks/useApiResource'
import api from '../../services/api'

function errorDetail(err) {
  const detail = err.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((d) => d.msg).join('; ')
  return 'Something went wrong. Please try again.'
}

export default function HostelAllocation() {
  const approved = useApiResource('/hostel/applications?status=approved')
  const active = useApiResource('/hostel/allocations?active=true')
  const rooms = useApiResource('/hostel/rooms?bed_status=available')

  const [applicationId, setApplicationId] = useState('')
  const [bedId, setBedId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [releasingId, setReleasingId] = useState(null)
  const [message, setMessage] = useState(null) // { type: 'success' | 'error', text }

  const loading = approved.loading || active.loading || rooms.loading
  const error = approved.error || active.error || rooms.error

  function reloadAll() {
    approved.reload()
    active.reload()
    rooms.reload()
  }

  const allocations = active.data ?? []
  const allocatedApplicationIds = new Set(allocations.map((a) => a.application_id))
  const unallocated = (approved.data ?? []).filter((a) => !allocatedApplicationIds.has(a.id))

  const beds = (rooms.data ?? []).flatMap((room) =>
    (room.beds ?? [])
      .filter((bed) => bed.status === 'available')
      .map((bed) => ({
        id: bed.id,
        label: `${room.building} - Room ${room.room_number} - Bed ${bed.bed_label}`,
      })),
  )

  async function submit(e) {
    e.preventDefault()
    if (!applicationId || !bedId) return
    setSubmitting(true)
    setMessage(null)
    try {
      await api.post('/hostel/allocations', {
        application_id: Number(applicationId),
        bed_id: Number(bedId),
      })
      setMessage({ type: 'success', text: 'Bed allocated.' })
      setApplicationId('')
      setBedId('')
      reloadAll()
    } catch (err) {
      // Keep form values so the admin can adjust and retry.
      setMessage({ type: 'error', text: errorDetail(err) })
    } finally {
      setSubmitting(false)
    }
  }

  async function release(id) {
    setReleasingId(id)
    setMessage(null)
    try {
      await api.patch(`/hostel/allocations/${id}`, { active: false })
      setMessage({ type: 'success', text: 'Allocation released.' })
      reloadAll()
    } catch (err) {
      setMessage({ type: 'error', text: errorDetail(err) })
    } finally {
      setReleasingId(null)
    }
  }

  const columns = [
    { key: 'student_full_name', header: 'Name' },
    { key: 'student_roll_number', header: 'Roll number' },
    { key: 'room_building', header: 'Building' },
    { key: 'room_number', header: 'Room' },
    { key: 'bed_label', header: 'Bed' },
    {
      key: 'allocated_at',
      header: 'Allocated',
      render: (row) => new Date(row.allocated_at).toLocaleDateString(),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <button
          type="button"
          disabled={releasingId === row.id}
          onClick={() => release(row.id)}
          className="rounded bg-red-600 px-3 py-1 text-white hover:bg-red-700 disabled:opacity-50"
        >
          Release
        </button>
      ),
    },
  ]

  return (
    <div>
      <h2 className="mb-4 text-xl font-semibold text-gray-900">Hostel Allocation</h2>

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

      <ResourceState loading={loading} error={error} onRetry={reloadAll}>
        <form onSubmit={submit} className="mb-6 flex flex-wrap items-end gap-4">
          <label className="min-w-0 text-sm text-gray-700">
            Approved application
            <select
              value={applicationId}
              onChange={(e) => setApplicationId(e.target.value)}
              className="mt-1 block rounded border px-2 py-1"
            >
              <option value="">Select application</option>
              {unallocated.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.student_full_name} ({a.student_roll_number})
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-0 text-sm text-gray-700">
            Available bed
            <select
              value={bedId}
              onChange={(e) => setBedId(e.target.value)}
              className="mt-1 block rounded border px-2 py-1"
            >
              <option value="">Select bed</option>
              {beds.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </label>
          <SubmitButton
            pending={submitting}
            pendingLabel="Allocating..."
            disabled={!applicationId || !bedId}
          >
            Allocate
          </SubmitButton>
        </form>
        {unallocated.length === 0 && (
          <p className="mb-4 text-sm text-gray-500">No approved applications awaiting allocation.</p>
        )}

        <h3 className="mb-2 text-lg font-medium text-gray-900">Active allocations</h3>
        <DataTable columns={columns} data={allocations} emptyMessage="No active allocations." />
      </ResourceState>
    </div>
  )
}
