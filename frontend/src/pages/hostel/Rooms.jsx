import { useState } from 'react'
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

const STATUS_STYLES = {
  available: 'bg-green-100 text-green-800',
  occupied: 'bg-blue-100 text-blue-800',
  unavailable: 'bg-gray-200 text-gray-700',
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

  const inputClass = 'rounded border px-2 py-1 text-sm'

  return (
    <div>
      <h2 className="mb-4 text-xl font-semibold text-gray-900">Hostel Rooms</h2>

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

      <div className="mb-6 grid gap-4 md:grid-cols-2">
        <form onSubmit={createRoom} className="rounded border bg-white p-4" aria-label="Create room">
          <h3 className="mb-2 font-medium text-gray-900">Create room</h3>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-sm text-gray-700">
              Building
              <input
                type="text"
                required
                maxLength={50}
                value={roomForm.building}
                onChange={(e) => setRoomForm({ ...roomForm, building: e.target.value })}
                className={`${inputClass} mt-1 block`}
              />
            </label>
            <label className="text-sm text-gray-700">
              Room number
              <input
                type="text"
                required
                maxLength={20}
                value={roomForm.room_number}
                onChange={(e) => setRoomForm({ ...roomForm, room_number: e.target.value })}
                className={`${inputClass} mt-1 block`}
              />
            </label>
            <label className="text-sm text-gray-700">
              Capacity
              <input
                type="number"
                required
                min={1}
                max={20}
                value={roomForm.capacity}
                onChange={(e) => setRoomForm({ ...roomForm, capacity: e.target.value })}
                className={`${inputClass} mt-1 block w-24`}
              />
            </label>
            <SubmitButton pending={busy} pendingLabel="Saving...">
              Create room
            </SubmitButton>
          </div>
        </form>

        <form onSubmit={addBed} className="rounded border bg-white p-4" aria-label="Add bed">
          <h3 className="mb-2 font-medium text-gray-900">Add bed</h3>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-sm text-gray-700">
              Room
              <select
                required
                value={bedForm.room_id}
                onChange={(e) => setBedForm({ ...bedForm, room_id: e.target.value })}
                className={`${inputClass} mt-1 block`}
              >
                <option value="">Select room</option>
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.building} {room.room_number}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm text-gray-700">
              Bed label
              <input
                type="text"
                required
                maxLength={20}
                value={bedForm.bed_label}
                onChange={(e) => setBedForm({ ...bedForm, bed_label: e.target.value })}
                className={`${inputClass} mt-1 block`}
              />
            </label>
            <SubmitButton pending={busy} pendingLabel="Saving...">
              Add bed
            </SubmitButton>
          </div>
        </form>
      </div>

      <ResourceState
        loading={loading}
        error={error}
        onRetry={reload}
        empty={rooms.length === 0}
        emptyTitle="hostel rooms"
        emptyHint="Use the Create room form above to add one."
      >
        {rooms.length > 0 && (
          <div className="overflow-x-auto rounded border bg-white">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-700">
                <tr>
                  <th className="px-3 py-2">Building</th>
                  <th className="px-3 py-2">Room number</th>
                  <th className="px-3 py-2">Capacity</th>
                  <th className="px-3 py-2">Beds</th>
                </tr>
              </thead>
              <tbody>
                {rooms.map((room) => (
                  <tr key={room.id} className="border-t align-top">
                    <td className="px-3 py-2">{room.building}</td>
                    <td className="px-3 py-2">{room.room_number}</td>
                    <td className="px-3 py-2">{room.capacity}</td>
                    <td className="px-3 py-2">
                      {room.beds.length === 0 ? (
                        <span className="text-gray-500">No beds</span>
                      ) : (
                        <ul className="space-y-1">
                          {room.beds.map((bed) => (
                            <li key={bed.id} className="flex min-w-0 flex-wrap items-center gap-2">
                              <span>{bed.bed_label}</span>
                              <span
                                className={`rounded px-2 py-0.5 text-xs ${STATUS_STYLES[bed.status] ?? ''}`}
                              >
                                {bed.status}
                              </span>
                              {bed.resident_full_name && (
                                <span className="text-xs text-gray-500">
                                  {bed.resident_full_name}
                                </span>
                              )}
                              {bed.status !== 'occupied' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => toggleUnavailable(bed)}
                                  className="rounded border px-2 py-0.5 text-xs hover:bg-gray-50 disabled:opacity-50"
                                >
                                  {bed.is_unavailable ? 'Mark available' : 'Mark unavailable'}
                                </button>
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
