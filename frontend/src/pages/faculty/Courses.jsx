import { useEffect, useState } from 'react'
import CourseSelect from '../../components/CourseSelect'
import DashboardCard from '../../components/DashboardCard'
import DataList from '../../components/DataList'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import api from '../../services/api'
import { formatLabel } from '../../utils/formatLabel'
import { formatNumber } from '../../utils/formatNumber'

const COLUMNS = [
  { key: 'roll_number', header: 'Roll number', sortable: true },
  { key: 'full_name', header: 'Name', sortable: true },
  {
    key: 'email',
    header: 'Email',
    sortable: true,
    render: (row) => <span className="break-all">{row.email}</span>,
  },
  {
    key: 'program',
    header: 'Program',
    sortable: true,
    render: (row) => formatLabel(row.program),
    searchValue: (row) => formatLabel(row.program),
  },
  {
    key: 'semester',
    header: 'Semester',
    sortable: true,
    type: 'number',
    render: (row) => <span className="tabular-nums">{formatNumber(row.semester, 0)}</span>,
    searchValue: (row) => formatNumber(row.semester, 0),
  },
]

export default function Courses() {
  const [courseId, setCourseId] = useState('')
  const [students, setStudents] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    setStudents([])
    setError(null)
    if (!courseId) {
      setLoading(false)
      return undefined
    }
    let cancelled = false
    setLoading(true)
    api
      .get(`/courses/${courseId}/students`)
      .then((res) => {
        if (!cancelled) setStudents(res.data ?? [])
      })
      .catch((err) => {
        if (!cancelled) setError(err)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [courseId, tick])

  return (
    <div className="space-y-6">
      <PageHeader title="Courses" />
      <DashboardCard>
        <CourseSelect value={courseId} onChange={setCourseId} />
      </DashboardCard>

      {courseId && (
        <DashboardCard title="Class list">
          <ResourceState loading={loading} error={error} onRetry={() => setTick((t) => t + 1)} skeleton="table">
            <DataList
              columns={COLUMNS}
              searchLabel="Search students"
              data={students.map((s) => ({ ...s, id: s.student_id }))}
              emptyMessage="No students enrolled in this course."
            />
          </ResourceState>
        </DashboardCard>
      )}
    </div>
  )
}
