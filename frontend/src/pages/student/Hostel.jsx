import { useState } from 'react'
import DashboardCard from '../../components/DashboardCard'
import ResourceState from '../../components/ResourceState'
import StatusBadge from '../../components/StatusBadge'
import useApiResource from '../../hooks/useApiResource'
import api from '../../services/api'

const ROOM_TYPES = [
  { value: 'single', label: 'Single' },
  { value: 'double', label: 'Double' },
  { value: 'shared', label: 'Shared' },
]

function errorMessage(err) {
  const detail = err?.response?.data?.detail
  if (typeof detail === 'string' && detail) return detail
  if (Array.isArray(detail) && detail.length) {
    return detail.map((d) => d?.msg ?? String(d)).join('; ')
  }
  return 'Could not submit the application. Please try again.'
}

export default function Hostel() {
  const { data, loading, error, reload } = useApiResource('/students/me/hostel')
  const [roomType, setRoomType] = useState('single')
  const [specialRequirements, setSpecialRequirements] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState(null)

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      const trimmed = specialRequirements.trim()
      await api.post('/students/me/hostel/application', {
        preferred_room_type: roomType,
        special_requirements: trimmed || null,
      })
      setSpecialRequirements('')
      reload()
    } catch (err) {
      setSubmitError(errorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const application = data?.application ?? null
  const allocation = data?.allocation ?? null

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-900">Hostel</h2>
      <ResourceState loading={loading} error={error} onRetry={reload}>
        {data && (
          <>
            <DashboardCard title="Application status">
              {application ? (
                <div className="space-y-2 text-sm text-gray-700">
                  <p className="flex items-center gap-2">
                    <span>Status:</span>
                    <StatusBadge status={application.status} />
                  </p>
                  <p>Preferred room type: {application.preferred_room_type}</p>
                  {application.remarks && <p>Remarks: {application.remarks}</p>}
                </div>
              ) : (
                <p className="text-sm text-gray-500">No application submitted</p>
              )}
            </DashboardCard>

            {allocation && (
              <DashboardCard title="Allocated room">
                <div className="space-y-1 text-sm text-gray-700">
                  <p>Room number: {allocation.room_number}</p>
                  <p>Bed: {allocation.bed_label}</p>
                </div>
              </DashboardCard>
            )}

            {data.can_apply && (
              <DashboardCard title="Apply for hostel">
                <form onSubmit={handleSubmit} className="space-y-3">
                  <div>
                    <label htmlFor="preferred_room_type" className="block text-sm font-medium text-gray-700">
                      Room type
                    </label>
                    <select
                      id="preferred_room_type"
                      value={roomType}
                      onChange={(e) => setRoomType(e.target.value)}
                      className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm"
                    >
                      {ROOM_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="special_requirements" className="block text-sm font-medium text-gray-700">
                      Special requirements (optional)
                    </label>
                    <textarea
                      id="special_requirements"
                      rows={3}
                      value={specialRequirements}
                      onChange={(e) => setSpecialRequirements(e.target.value)}
                      className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm"
                    />
                  </div>
                  {submitError && (
                    <p role="alert" className="rounded border border-red-300 bg-red-50 p-2 text-sm text-red-800">
                      {submitError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {submitting ? 'Submitting...' : 'Submit application'}
                  </button>
                </form>
              </DashboardCard>
            )}
          </>
        )}
      </ResourceState>
    </div>
  )
}
