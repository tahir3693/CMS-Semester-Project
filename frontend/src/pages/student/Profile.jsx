import { useState } from 'react'
import DashboardCard from '../../components/DashboardCard'
import ResourceState from '../../components/ResourceState'
import useApiResource from '../../hooks/useApiResource'
import api from '../../services/api'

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
        <dl className="grid grid-cols-1 gap-3 text-sm text-gray-700 sm:grid-cols-2">
          <div><dt className="text-gray-500">Name</dt><dd>{saved.full_name}</dd></div>
          <div><dt className="text-gray-500">Email</dt><dd>{saved.email}</dd></div>
          <div><dt className="text-gray-500">Roll number</dt><dd>{saved.roll_number}</dd></div>
          <div><dt className="text-gray-500">Program</dt><dd>{saved.program}</dd></div>
        </dl>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block text-sm text-gray-700">
            Phone
            <input
              type="tel"
              className="mt-1 block w-full rounded border px-2 py-1"
              value={phone}
              maxLength={20}
              onChange={(e) => {
                setPhone(e.target.value)
                setSuccess('')
              }}
            />
          </label>
          <label className="block text-sm text-gray-700">
            Address
            <input
              type="text"
              className="mt-1 block w-full rounded border px-2 py-1"
              value={address}
              maxLength={255}
              onChange={(e) => {
                setAddress(e.target.value)
                setSuccess('')
              }}
            />
          </label>
        </div>

        {error && (
          <p role="alert" className="rounded border border-red-300 bg-red-50 p-2 text-sm text-red-800">
            {error}
          </p>
        )}
        {success && (
          <p role="status" className="rounded border border-green-300 bg-green-50 p-2 text-sm text-green-800">
            {success}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save'}
        </button>
      </form>
    </DashboardCard>
  )
}

export default function Profile() {
  const { data, loading, error, reload } = useApiResource('/students/me')

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-900">My Profile</h2>
      <ResourceState loading={loading} error={error} onRetry={reload}>
        {data && <ProfileForm profile={data} />}
      </ResourceState>
    </div>
  )
}
