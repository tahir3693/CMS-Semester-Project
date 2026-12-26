import { useState } from 'react'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import SubmitButton from '../../components/SubmitButton'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Input from '../../components/ui/Input'
import Select from '../../components/ui/Select'
import useApiResource from '../../hooks/useApiResource'
import api from '../../services/api'

function errorDetail(err) {
  const detail = err.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((d) => d.msg).join('; ')
  return 'Something went wrong. Please try again.'
}

const STATUS_STYLES = {
  available: 'bg-success-100 text-success-800',
  occupied: 'bg-primary-100 text-primary-800',
  unavailable: 'bg-neutral-100 text-neutral-700',
}

export default function HostelRooms() {
  const { data, loading, error, reload } = useApiResource('/hostel/rooms')
  const rooms = data ?? []

  const [roomForm, setRoomForm] = useState({ building: '', room_number: '', capacity: '' })
  const [bedForm, setBedForm] = useState({ room_id: '', bed_label: '' })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null) // { type: 'success' | 'error', text }

  async function submit(request, successText, onSuccess) {
    setBusy(true)
    setMessage(null)
    try {
      await request()
      setMessage({ type: 'success', text: successText })
      onSuccess?.()
      reload()
    } catch (err) {
      setMessage({ type: 'error', text: errorDetail(err) })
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

  return (
    <div className="space-y-6">
      <PageHeader title="Rooms" />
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
          <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
            <table className="min-w-full divide-y divide-neutral-200 text-left text-sm">
              <thead className="bg-neutral-50 text-sm font-medium text-neutral-600">
                <tr>
                  <th className="px-4 py-3">Building</th>
                  <th className="px-4 py-3">Room number</th>
                  <th className="px-4 py-3">Capacity</th>
                  <th className="px-4 py-3">Beds</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {rooms.map((room) => (
                  <tr key={room.id} className="align-top hover:bg-neutral-50">
                    <td className="px-4 py-3">{room.building}</td>
                    <td className="px-4 py-3">{room.room_number}</td>
                    <td className="px-4 py-3">{room.capacity}</td>
                    <td className="px-4 py-3">
                      {room.beds.length === 0 ? (
                        <span className="text-neutral-600">No beds</span>
                      ) : (
                        <ul className="space-y-2">
                          {room.beds.map((bed) => (
                            <li key={bed.id} className="flex min-w-0 flex-wrap items-center gap-2">
                              <span>{bed.bed_label}</span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[bed.status] ?? 'bg-neutral-100 text-neutral-700'}`}
                              >
                                {bed.status}
                              </span>
                              {bed.resident_full_name && (
                                <span className="text-xs text-neutral-600">
                                  {bed.resident_full_name}
                                </span>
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
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ResourceState>
    </div>
  )
}
