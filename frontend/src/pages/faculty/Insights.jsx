import { useEffect, useState } from 'react'
import CourseSelect from '../../components/CourseSelect'
import DashboardCard from '../../components/DashboardCard'
import DataTable from '../../components/DataTable'
import ResourceState from '../../components/ResourceState'
import StatusBadge from '../../components/StatusBadge'
import api from '../../services/api'

const STATUS_OPTIONS = ['Normal', 'Needs Attention', 'At Risk']

function formatPercent(value) {
  return value === null || value === undefined ? 'N/A' : `${value}%`
}

export default function Insights() {
  const [courseId, setCourseId] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [students, setStudents] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!courseId) {
      setStudents([])
      setError(null)
      return undefined
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    api
      .get(`/courses/${courseId}/performance`)
      .then((res) => {
        if (!cancelled) setStudents(res.data.students ?? [])
      })
      .catch((err) => {
        if (!cancelled) {
          setStudents([])
          setError(err)
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [courseId, tick])

  const rows = students
    .filter((s) => !statusFilter || s.status === statusFilter)
    .map((s) => ({ ...s, id: s.student_id }))

  const columns = [
    { key: 'roll_number', header: 'Roll number' },
    { key: 'full_name', header: 'Name' },
    {
      key: 'attendance_percentage',
      header: 'Attendance %',
      render: (row) => formatPercent(row.attendance_percentage),
    },
    {
      key: 'average_marks_percentage',
      header: 'Average marks %',
      render: (row) => formatPercent(row.average_marks_percentage),
    },
    { key: 'status', header: 'Status', render: (row) => <StatusBadge status={row.status} /> },
  ]

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-900">Insights</h2>
      <DashboardCard>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <CourseSelect
            value={courseId}
            onChange={(id) => {
              setCourseId(id)
              setStatusFilter('')
            }}
          />
          <label className="block text-sm text-gray-700">
            Status
            <select
              className="mt-1 block w-full rounded border px-2 py-1"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        </div>
      </DashboardCard>

      {courseId && (
        <DashboardCard title="Student performance">
          <ResourceState loading={loading} error={error} onRetry={() => setTick((t) => t + 1)}>
            <DataTable
              columns={columns}
              data={rows}
              emptyMessage="No students match the selected status."
            />
            <p className="mt-3 text-xs text-gray-500">
              Decision support only. Review each student before taking any action.
            </p>
          </ResourceState>
        </DashboardCard>
      )}
    </div>
  )
}
