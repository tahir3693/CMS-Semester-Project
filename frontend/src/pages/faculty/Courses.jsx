import { useEffect, useState } from 'react'
import CourseSelect from '../../components/CourseSelect'
import DashboardCard from '../../components/DashboardCard'
import DataList from '../../components/DataList'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import api from '../../services/api'

const COLUMNS = [
  { key: 'roll_number', header: 'Roll number', sortable: true },
  { key: 'full_name', header: 'Name', sortable: true },
  { key: 'email', header: 'Email', sortable: true },
  { key: 'program', header: 'Program', sortable: true },
  {
    key: 'semester',
    header: 'Semester',
    sortable: true,
    type: 'number',
    render: (row) => row.semester ?? '-',
    searchValue: (row) => row.semester ?? '-',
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
