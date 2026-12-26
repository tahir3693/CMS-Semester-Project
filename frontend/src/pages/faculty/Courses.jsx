import { useEffect, useState } from 'react'
import CourseSelect from '../../components/CourseSelect'
import DashboardCard from '../../components/DashboardCard'
import DataTable from '../../components/DataTable'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import api from '../../services/api'

const COLUMNS = [
  { key: 'roll_number', header: 'Roll number' },
  { key: 'full_name', header: 'Name' },
  { key: 'email', header: 'Email' },
  { key: 'program', header: 'Program' },
  { key: 'semester', header: 'Semester', render: (row) => row.semester ?? '-' },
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
            <DataTable
              columns={COLUMNS}
              data={students.map((s) => ({ ...s, id: s.student_id }))}
              emptyMessage="No students enrolled in this course."
            />
          </ResourceState>
        </DashboardCard>
      )}
    </div>
  )
}
