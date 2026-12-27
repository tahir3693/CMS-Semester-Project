import { useState } from 'react'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import StatusBadge from '../../components/StatusBadge'
import SubmitButton from '../../components/SubmitButton'
import Card from '../../components/ui/Card'
import Select from '../../components/ui/Select'
import Textarea from '../../components/ui/Textarea'
import { useToast } from '../../components/ui/Toast'
import useApiResource from '../../hooks/useApiResource'
import api from '../../services/api'
import { getErrorMessage } from '../../utils/errorMessage'
import { formatLabel } from '../../utils/formatLabel'
import { formatDate } from '../../utils/formatNumber'

const ROOM_TYPES = [
  { value: 'single', label: 'Single' },
  { value: 'double', label: 'Double' },
  { value: 'shared', label: 'Shared' },
]

export default function Hostel() {
  const { data, loading, error, reload } = useApiResource('/students/me/hostel')
  const [roomType, setRoomType] = useState('single')
  const [specialRequirements, setSpecialRequirements] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const toast = useToast()

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting) return
    setSubmitting(true)
    try {
      const trimmed = specialRequirements.trim()
      await api.post('/students/me/hostel/application', {
        preferred_room_type: roomType,
        special_requirements: trimmed || null,
      })
      setSpecialRequirements('')
      toast.success('Hostel application submitted.')
      reload()
    } catch (err) {
      toast.error(getErrorMessage(err).message)
    } finally {
      setSubmitting(false)
    }
  }

  const application = data?.application ?? null
  const allocation = data?.allocation ?? null

  return (
    <div className="space-y-6">
      <PageHeader title="Hostel" />
      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="cards">
        {data && (
          <div className="space-y-6">
            <Card title="Application status">
              {application ? (
                <div className="space-y-2 text-sm text-neutral-700">
                  <p className="flex min-w-0 items-center gap-2">
                    <span>Status:</span>
                    <StatusBadge status={application.status} />
                  </p>
                  <p>Preferred room type: {formatLabel(application.preferred_room_type)}</p>
                  {application.submitted_at && <p>Submitted: {formatDate(application.submitted_at)}</p>}
                  {application.remarks && <p className="break-words">Remarks: {application.remarks}</p>}
                </div>
              ) : (
                <p className="text-sm text-neutral-600">No application submitted</p>
              )}
            </Card>
            {allocation && (
              <Card title="Allocated room">
                <div className="space-y-1 text-sm text-neutral-700">
                  <p>Room number: {allocation.room_number}</p>
                  <p>Bed: {allocation.bed_label}</p>
                  {allocation.allocated_at && <p>Allocated: {formatDate(allocation.allocated_at)}</p>}
                </div>
              </Card>
            )}
            {data.can_apply && (
              <Card title="Apply for hostel">
                <form onSubmit={handleSubmit} className="space-y-4">
                  <Select
                    id="preferred_room_type"
                    label="Room type"
                    value={roomType}
                    onChange={(e) => setRoomType(e.target.value)}
                  >
                    {ROOM_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {formatLabel(t.value)}
                      </option>
                    ))}
                  </Select>
                  <Textarea
                    id="special_requirements"
                    label="Special requirements (optional)"
                    rows={3}
                    value={specialRequirements}
                    onChange={(e) => setSpecialRequirements(e.target.value)}
                  />
                  <SubmitButton pending={submitting} pendingLabel="Submitting...">
                    Submit application
                  </SubmitButton>
                </form>
              </Card>
            )}
          </div>
        )}
      </ResourceState>
    </div>
  )
}
