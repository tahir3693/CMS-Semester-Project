import { useState } from 'react'
import DashboardCard from '../../components/DashboardCard'
import Input from '../../components/ui/Input'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import SubmitButton from '../../components/SubmitButton'
import useApiResource from '../../hooks/useApiResource'
import api from '../../services/api'
import { EMPTY_LABEL, formatLabel } from '../../utils/formatLabel'

function errorDetail(err) {
  const detail = err.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((d) => d.msg).filter(Boolean).join('; ') || 'Request failed.'
  return 'Could not save your profile. Please try again.'
}

function ProfileForm({ profile }) {
  const [saved, setSaved] = useState(profile)
  const [phone, setPhone] = useState(profile.phone ?? '')
  const [address, setAddress] = useState(profile.address ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const res = await api.patch('/students/me', { phone, address })
      setSaved(res.data)
      setPhone(res.data.phone ?? '')
      setAddress(res.data.address ?? '')
      setSuccess('Profile saved successfully.')
    } catch (err) {
      setError(errorDetail(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <DashboardCard title="My details">
      <form onSubmit={handleSubmit} className="space-y-4">
        <dl className="grid grid-cols-1 gap-3 text-sm text-neutral-700 sm:grid-cols-2">
          <div className="min-w-0"><dt className="text-neutral-600">Name</dt><dd className="break-words">{saved.full_name || EMPTY_LABEL}</dd></div>
          <div className="min-w-0"><dt className="text-neutral-600">Email</dt><dd className="break-words">{saved.email || EMPTY_LABEL}</dd></div>
          <div className="min-w-0"><dt className="text-neutral-600">Roll number</dt><dd className="break-words">{saved.roll_number || EMPTY_LABEL}</dd></div>
          <div className="min-w-0"><dt className="text-neutral-600">Program</dt><dd className="break-words">{formatLabel(saved.program)}</dd></div>
        </dl>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="Phone" type="tel"
              value={phone}
              maxLength={20}
              onChange={(e) => {
                setPhone(e.target.value)
                setSuccess('')
              }}
            />
          <Input label="Address" type="text"
              value={address}
              maxLength={255}
              onChange={(e) => {
                setAddress(e.target.value)
                setSuccess('')
              }}
            />
        </div>

        {error && (
          <p role="alert" className="rounded border border-danger-600 bg-danger-50 p-2 text-sm text-danger-800">
            {error}
          </p>
        )}
        {success && (
          <p role="status" className="rounded border border-success-600 bg-success-50 p-2 text-sm text-success-800">
            {success}
          </p>
        )}

        <SubmitButton pending={saving} pendingLabel="Saving...">
          Save
        </SubmitButton>
      </form>
    </DashboardCard>
  )
}

export default function Profile() {
  const { data, loading, error, reload } = useApiResource('/students/me')

  return (
    <div className="space-y-6">
      <PageHeader title="Profile" />
      <ResourceState loading={loading} error={error} onRetry={reload} skeleton="form">
        {data && <ProfileForm profile={data} />}
      </ResourceState>
    </div>
  )
}
