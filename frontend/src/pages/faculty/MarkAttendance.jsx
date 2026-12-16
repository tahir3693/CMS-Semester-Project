import { useEffect, useState } from 'react'
import DashboardCard from '../../components/DashboardCard'
import DataTable from '../../components/DataTable'
import ResourceState from '../../components/ResourceState'
import useApiResource from '../../hooks/useApiResource'
import api from '../../services/api'

const STATUSES = ['present', 'absent', 'leave']

function todayString() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function errorDetail(err) {
  const detail = err.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((d) => d.msg).filter(Boolean).join('; ') || 'Request failed.'
  return 'Could not save attendance. Please try again.'
}

export default function MarkAttendance() {
  const courses = useApiResource('/faculty/me/courses')
  const [courseId, setCourseId] = useState('')
  const [date, setDate] = useState('')
  const [roster, setRoster] = useState([])
  const [statuses, setStatuses] = useState({})
  const [rosterLoading, setRosterLoading] = useState(false)
  const [rosterError, setRosterError] = useState(null)
  const [rosterTick, setRosterTick] = useState(0)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [success, setSuccess] = useState('')
  const [dates, setDates] = useState([])
  const [summary, setSummary] = useState(null)
  const [overviewLoading, setOverviewLoading] = useState(false)
  const [overviewError, setOverviewError] = useState(null)
  const [overviewTick, setOverviewTick] = useState(0)
  const today = todayString()

  useEffect(() => {
    if (!courseId) {
      setDates([])
      setSummary(null)
      setOverviewError(null)
      return undefined
    }
    let cancelled = false
    setOverviewLoading(true)
    setOverviewError(null)
    Promise.all([
      api.get(`/courses/${courseId}/attendance/dates`),
      api.get(`/courses/${courseId}/attendance/summary`),
    ])
      .then(([d, s]) => {
        if (cancelled) return
        setDates(Array.isArray(d.data) ? d.data : [])
        setSummary(s.data)
      })
      .catch((err) => {
        if (!cancelled) {
          setDates([])
          setSummary(null)
          setOverviewError(err)
        }
      })
      .finally(() => {
        if (!cancelled) setOverviewLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [courseId, overviewTick])

  useEffect(() => {
    if (!courseId || !date) {
      setRoster([])
      setStatuses({})
      return undefined
    }
    let cancelled = false
    setRosterLoading(true)
    setRosterError(null)
    setSaveError('')
    setSuccess('')
    api
      .get(`/courses/${courseId}/attendance`, { params: { date } })
      .then((res) => {
        if (cancelled) return
        const students = res.data.students ?? []
        setRoster(students)
        const initial = {}
        for (const s of students) initial[s.student_id] = s.status ?? 'present'
        setStatuses(initial)
      })
      .catch((err) => {
        if (!cancelled) {
          setRoster([])
          setRosterError(err)
        }
      })
      .finally(() => {
        if (!cancelled) setRosterLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [courseId, date, rosterTick])

  async function handleSave() {
    setSaving(true)
    setSaveError('')
    setSuccess('')
    try {
      await api.post(`/courses/${courseId}/attendance`, {
        attendance_date: date,
        records: roster.map((s) => ({ student_id: s.student_id, status: statuses[s.student_id] })),
      })
      setSuccess('Attendance saved successfully.')
      setOverviewTick((t) => t + 1)
    } catch (err) {
      setSaveError(errorDetail(err))
    } finally {
      setSaving(false)
    }
  }

  function setStatus(studentId, status) {
    setStatuses((prev) => ({ ...prev, [studentId]: status }))
    setSuccess('')
  }

  const columns = [
    { key: 'roll_number', header: 'Roll number' },
    { key: 'full_name', header: 'Name' },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <div className="flex gap-3">
          {STATUSES.map((status) => (
            <label key={status} className="flex items-center gap-1 capitalize">
              <input
                type="radio"
                name={`status-${row.student_id}`}
                value={status}
                checked={statuses[row.student_id] === status}
                onChange={() => setStatus(row.student_id, status)}
              />
              {status}
            </label>
          ))}
        </div>
      ),
    },
  ]

  const dateColumns = [
    { key: 'attendance_date', header: 'Date' },
    { key: 'present_count', header: 'Present' },
    { key: 'absent_count', header: 'Absent' },
    { key: 'leave_count', header: 'Leave' },
    {
      key: 'select',
      header: 'Action',
      render: (row) => (
        <button
          type="button"
          className="text-blue-600 hover:underline"
          onClick={() => setDate(row.attendance_date)}
        >
          Edit {row.attendance_date}
        </button>
      ),
    },
  ]

  const summaryColumns = [
    { key: 'roll_number', header: 'Roll number' },
    { key: 'full_name', header: 'Name' },
    { key: 'present_count', header: 'Present' },
    { key: 'absent_count', header: 'Absent' },
    { key: 'leave_count', header: 'Leave' },
    { key: 'total_classes', header: 'Total' },
    {
      key: 'attendance_percentage',
      header: 'Attendance %',
      render: (row) => (row.attendance_percentage == null ? '-' : `${row.attendance_percentage}%`),
    },
  ]

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-900">Mark Attendance</h2>
      <ResourceState loading={courses.loading} error={courses.error} onRetry={courses.reload}>
        <DashboardCard>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-sm text-gray-700">
              Course
              <select
                className="mt-1 block w-full rounded border px-2 py-1"
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
              >
                <option value="">Select a course</option>
                {(courses.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} - {c.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm text-gray-700">
              Date
              <input
                type="date"
                className="mt-1 block w-full rounded border px-2 py-1"
                value={date}
                max={today}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
          </div>
        </DashboardCard>

        {courseId && (
          <DashboardCard title="Attendance overview">
            <ResourceState
              loading={overviewLoading}
              error={overviewError}
              onRetry={() => setOverviewTick((t) => t + 1)}
            >
              <h4 className="mb-2 text-sm font-medium text-gray-700">Recorded dates</h4>
              <DataTable
                columns={dateColumns}
                data={dates.map((d) => ({ ...d, id: d.attendance_date }))}
                emptyMessage="No attendance recorded yet."
              />
              <h4 className="mb-2 mt-4 text-sm font-medium text-gray-700">
                Summary ({summary?.total_classes_held ?? 0} classes held)
              </h4>
              <DataTable
                columns={summaryColumns}
                data={(summary?.students ?? []).map((s) => ({ ...s, id: s.student_id }))}
                emptyMessage="No students enrolled in this course."
              />
            </ResourceState>
          </DashboardCard>
        )}

        {courseId && date && (
          <DashboardCard title="Roster">
            <ResourceState
              loading={rosterLoading}
              error={rosterError}
              onRetry={() => setRosterTick((t) => t + 1)}
            >
              <DataTable
                columns={columns}
                data={roster.map((s) => ({ ...s, id: s.student_id }))}
                emptyMessage="No students enrolled in this course."
              />
              {roster.length > 0 && (
                <div className="mt-4 space-y-2">
                  {saveError && (
                    <p role="alert" className="rounded border border-red-300 bg-red-50 p-2 text-sm text-red-800">
                      {saveError}
                    </p>
                  )}
                  {success && (
                    <p role="status" className="rounded border border-green-300 bg-green-50 p-2 text-sm text-green-800">
                      {success}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving}
                    className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Save'}
                  </button>
                </div>
              )}
            </ResourceState>
          </DashboardCard>
        )}
      </ResourceState>
    </div>
  )
}
