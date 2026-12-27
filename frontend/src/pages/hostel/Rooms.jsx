import { useState } from 'react'
import DataList from '../../components/DataList'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import StatusBadge from '../../components/StatusBadge'
import SubmitButton from '../../components/SubmitButton'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Input from '../../components/ui/Input'
import Select from '../../components/ui/Select'
import { useToast } from '../../components/ui/Toast'
import useApiResource from '../../hooks/useApiResource'
import api from '../../services/api'
import { occupancyByBuilding } from '../../utils/dashboardData'
import { formatLabel } from '../../utils/formatLabel'
import { OccupancyList } from './OccupancyMeter'

function errorDetail(err) {
  const detail = err.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((d) => d.msg).join('; ')
  return 'Something went wrong. Please try again.'
}

export default function HostelRooms() {
  const toast = useToast()
  const { data, loading, error, reload } = useApiResource('/hostel/rooms')
  const rooms = data ?? []
  const buildings = occupancyByBuilding(rooms)

  const [roomForm, setRoomForm] = useState({ building: '', room_number: '', capacity: '' })
  const [bedForm, setBedForm] = useState({ room_id: '', bed_label: '' })
  const [busy, setBusy] = useState(false)

  async function submit(request, successText, onSuccess) {
    setBusy(true)
    try {
      await request()
      toast.success(successText)
      onSuccess?.()
      reload()
    } catch (err) {
      toast.error(errorDetail(err))
    } finally {
      setBusy(false)
    }
  }

  function createRoom(e) {
    e.preventDefault()
    submit(
      () =>
        api.post('/hostel/rooms', {
          building: roomForm.building.trim(),
          room_number: roomForm.room_number.trim(),
          capacity: Number(roomForm.capacity),
        }),
      'Room created.',
      () => setRoomForm({ building: '', room_number: '', capacity: '' }),
    )
  }

  function addBed(e) {
    e.preventDefault()
    submit(
      () => api.post(`/hostel/rooms/${bedForm.room_id}/beds`, { bed_label: bedForm.bed_label.trim() }),
      'Bed added.',
      () => setBedForm((prev) => ({ ...prev, bed_label: '' })),
    )
  }

  function toggleUnavailable(bed) {
    submit(
      () => api.patch(`/hostel/beds/${bed.id}`, { is_unavailable: !bed.is_unavailable }),
      bed.is_unavailable ? 'Bed marked available.' : 'Bed marked unavailable.',
    )
  }

  const columns = [
    { key: 'building', header: formatLabel('Building'), sortable: true },
    { key: 'room_number', header: formatLabel('Room number'), sortable: true },
    { key: 'capacity', header: formatLabel('Capacity'), sortable: true, type: 'number' },
    {
      key: 'beds',
      header: formatLabel('Beds'),
      searchValue: (room) =>
        (room.beds ?? []).map((bed) => `${bed.bed_label} ${bed.status} ${bed.resident_full_name ?? ''}`).join(' '),
      render: (room) =>
        (room.beds ?? []).length === 0 ? (
          <span className="text-neutral-600">No beds</span>
        ) : (
          <ul className="space-y-2">
            {room.beds.map((bed) => (
              <li key={bed.id} className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="break-words">{bed.bed_label}</span>
                <StatusBadge status={bed.status} />
                {bed.resident_full_name && (
                  <span className="min-w-0 break-words text-xs text-neutral-600">{bed.resident_full_name}</span>
                )}
                {bed.status !== 'occupied' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => toggleUnavailable(bed)}
                  >
                    {bed.is_unavailable ? 'Mark available' : 'Mark unavailable'}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader title="Rooms" />
      <div className="grid gap-4 md:grid-cols-2">
        <form onSubmit={createRoom} aria-label="Create room">
          <Card as="div" title="Create room">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Building"
                type="text"
                required
                maxLength={50}
                value={roomForm.building}
                onChange={(e) => setRoomForm({ ...roomForm, building: e.target.value })}
              />
              <Input
                label="Room number"
                type="text"
                required
                maxLength={20}
                value={roomForm.room_number}
                onChange={(e) => setRoomForm({ ...roomForm, room_number: e.target.value })}
              />
              <Input
                label="Capacity"
                type="number"
                required
                min={1}
                max={20}
                value={roomForm.capacity}
                onChange={(e) => setRoomForm({ ...roomForm, capacity: e.target.value })}
              />
              <div className="flex items-end">
                <SubmitButton pending={busy} pendingLabel="Saving...">
                  Create room
                </SubmitButton>
              </div>
            </div>
          </Card>
        </form>
        <form onSubmit={addBed} aria-label="Add bed">
          <Card as="div" title="Add bed">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                label="Room"
                required
                value={bedForm.room_id}
                onChange={(e) => setBedForm({ ...bedForm, room_id: e.target.value })}
              >
                <option value="">Select room</option>
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.building} {room.room_number}
                  </option>
                ))}
              </Select>
              <Input
                label="Bed label"
                type="text"
                required
                maxLength={20}
                value={bedForm.bed_label}
                onChange={(e) => setBedForm({ ...bedForm, bed_label: e.target.value })}
              />
              <div className="flex items-end">
                <SubmitButton pending={busy} pendingLabel="Saving...">
                  Add bed
                </SubmitButton>
              </div>
            </div>
          </Card>
        </form>
      </div>
      {buildings.length > 0 && (
        <Card title="Occupancy by building">
          <OccupancyList buildings={buildings} />
        </Card>
      )}

      <ResourceState
        loading={loading}
        error={error}
        onRetry={reload}
        empty={rooms.length === 0}
        emptyTitle="hostel rooms"
        emptyHint="Use the Create room form above to add one."
        skeleton="table"
      >
        {rooms.length > 0 && (
          <DataList
            columns={columns}
            data={rooms}
            emptyMessage="No rooms found."
            searchLabel="Search rooms"
            getRowKey={(row) => row.id}
          />
        )}
      </ResourceState>
    </div>
  )
}
