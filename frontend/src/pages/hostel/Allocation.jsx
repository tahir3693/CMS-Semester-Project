import { useState } from 'react'
import DataList from '../../components/DataList'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import SubmitButton from '../../components/SubmitButton'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Select from '../../components/ui/Select'
import { useToast } from '../../components/ui/Toast'
import useApiResource from '../../hooks/useApiResource'
import api from '../../services/api'
import { formatDate } from '../../utils/formatNumber'
import { formatLabel } from '../../utils/formatLabel'

function errorDetail(err) {
  const detail = err.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((d) => d.msg).join('; ')
  return 'Something went wrong. Please try again.'
}

export default function HostelAllocation() {
  const toast = useToast()
  const approved = useApiResource('/hostel/applications?status=approved')
  const active = useApiResource('/hostel/allocations?active=true')
  const rooms = useApiResource('/hostel/rooms?bed_status=available')

  const [applicationId, setApplicationId] = useState('')
  const [bedId, setBedId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [releasingId, setReleasingId] = useState(null)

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
    try {
      await api.post('/hostel/allocations', {
        application_id: Number(applicationId),
        bed_id: Number(bedId),
      })
      toast.success('Bed allocated.')
      setApplicationId('')
      setBedId('')
      reloadAll()
    } catch (err) {
      // Keep form values so the admin can adjust and retry.
      toast.error(errorDetail(err))
    } finally {
      setSubmitting(false)
    }
  }

  async function release(id) {
    setReleasingId(id)
    try {
      await api.patch(`/hostel/allocations/${id}`, { active: false })
      toast.success('Allocation released.')
      reloadAll()
    } catch (err) {
      toast.error(errorDetail(err))
    } finally {
      setReleasingId(null)
    }
  }

  const columns = [
    { key: 'student_full_name', header: formatLabel('Name'), sortable: true },
    { key: 'student_roll_number', header: formatLabel('Roll number'), sortable: true },
    { key: 'room_building', header: formatLabel('Building'), sortable: true },
    { key: 'room_number', header: formatLabel('Room'), sortable: true },
    { key: 'bed_label', header: formatLabel('Bed') },
    {
      key: 'allocated_at',
      header: formatLabel('Allocated'),
      sortable: true,
      render: (row) => formatDate(row.allocated_at),
    },
    {
      key: 'actions',
      header: formatLabel('Actions'),
      searchable: false,
      render: (row) => (
        <Button
          variant="danger"
          size="sm"
          disabled={releasingId === row.id}
          onClick={() => release(row.id)}
        >
          Release
        </Button>
      ),
    },
  ]
  return (
    <div className="space-y-6">
      <PageHeader title="Allocation" />
      <ResourceState
        loading={loading}
        error={error}
        onRetry={reloadAll}
        skeleton="cards-table"
      >
        <div className="space-y-6">
          <form onSubmit={submit}>
            <Card as="div" title="Allocate a bed">
              <div className="flex flex-wrap items-end gap-4">
                <div className="min-w-0 flex-1">
                  <Select
                    label="Approved application"
                    value={applicationId}
                    onChange={(e) => setApplicationId(e.target.value)}
                  >
                    <option value="">Select application</option>
                    {unallocated.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.student_full_name} ({a.student_roll_number})
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="min-w-0 flex-1">
                  <Select
                    label="Available bed"
                    value={bedId}
                    onChange={(e) => setBedId(e.target.value)}
                  >
                    <option value="">Select bed</option>
                    {beds.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <SubmitButton
                  pending={submitting}
                  pendingLabel="Allocating..."
                  disabled={!applicationId || !bedId}
                >
                  Allocate
                </SubmitButton>
              </div>
              {unallocated.length === 0 && (
                <p className="mt-4 text-sm text-neutral-600">
                  No approved applications awaiting allocation.
                </p>
              )}
              {beds.length === 0 && (
                <p className="mt-2 text-sm text-neutral-600">No available beds.</p>
              )}
            </Card>
          </form>
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-neutral-900">Active allocations</h2>
            <DataList
              columns={columns}
              data={allocations}
              emptyMessage="No active allocations."
              searchLabel="Search allocations"
              getRowKey={(row) => row.id}
            />
          </section>
        </div>
      </ResourceState>
    </div>
  )
}
