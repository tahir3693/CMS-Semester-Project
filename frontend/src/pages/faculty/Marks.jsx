import { useEffect, useState } from 'react'
import ChartCard from '../../components/charts/ChartCard'
import MarksChart from '../../components/charts/MarksChart'
import CourseSelect from '../../components/CourseSelect'
import DashboardCard from '../../components/DashboardCard'
import DataTable from '../../components/DataTable'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import SubmitButton from '../../components/SubmitButton'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import Select from '../../components/ui/Select'
import api from '../../services/api'
import { summarizeSeries, toSeries } from '../../utils/chartData'

const ASSESSMENT_TYPES = ['quiz', 'assignment', 'midterm', 'final']

function errorDetail(err, fallback) {
  const detail = err.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((d) => d.msg).filter(Boolean).join('; ') || fallback
  return fallback
}

function isNumber(value) {
  return value !== '' && value !== null && value !== undefined && Number.isFinite(Number(value))
}

export default function Marks() {
  const [courseId, setCourseId] = useState('')
  const [assessmentType, setAssessmentType] = useState('quiz')
  const [maxScore, setMaxScore] = useState('')
  const [scores, setScores] = useState({})
  const [students, setStudents] = useState([])
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState(null)
  const [tick, setTick] = useState(0)
  const [fieldErrors, setFieldErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [actionError, setActionError] = useState('')
  const [success, setSuccess] = useState('')

  // Load the course marks.
  useEffect(() => {
    if (!courseId) {
      setStudents([])
      setLoadError(null)
      return undefined
    }
    let cancelled = false
    setLoading(true)
    setLoadError(null)
    api
      .get(`/courses/${courseId}/marks`)
      .then((res) => {
        if (!cancelled) setStudents(res.data.students ?? [])
      })
      .catch((err) => {
        if (!cancelled) {
          setStudents([])
          setLoadError(err)
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [courseId, tick])

  // Prefill score inputs (and total marks) from existing marks of the chosen type.
  useEffect(() => {
    const next = {}
    let existingMax = null
    for (const s of students) {
      const mark = (s.marks ?? []).find((m) => m.assessment_type === assessmentType)
      next[s.student_id] = mark ? String(mark.score) : ''
      if (mark && existingMax === null) existingMax = mark.max_score
    }
    setScores(next)
    setFieldErrors({})
    if (existingMax !== null) setMaxScore(String(existingMax))
  }, [students, assessmentType])

  function changeCourse(id) {
    setCourseId(id)
    setSuccess('')
    setActionError('')
    setMaxScore('')
  }

  function validate() {
    const errors = {}
    const total = Number(maxScore)
    if (!isNumber(maxScore) || total <= 0 || total > 1000) {
      errors.maxScore = 'Total marks must be greater than 0 and at most 1000.'
    }
    for (const s of students) {
      const raw = scores[s.student_id]
      if (raw === '' || raw === undefined) continue
      if (!isNumber(raw)) {
        errors[s.student_id] = 'Enter a number.'
      } else if (Number(raw) < 0) {
        errors[s.student_id] = 'Marks cannot be below 0.'
      } else if (!errors.maxScore && Number(raw) > total) {
        errors[s.student_id] = `Marks cannot exceed total marks (${maxScore}).`
      }
    }
    return errors
  }

  async function handleSave() {
    setSuccess('')
    setActionError('')
    const errors = validate()
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return
    const records = students
      .filter((s) => scores[s.student_id] !== '' && scores[s.student_id] !== undefined)
      .map((s) => ({ student_id: s.student_id, score: Number(scores[s.student_id]) }))
    if (records.length === 0) {
      setActionError('Enter marks for at least one student.')
      return
    }
    setSaving(true)
    try {
      await api.post(`/courses/${courseId}/marks`, {
        assessment_type: assessmentType,
        max_score: Number(maxScore),
        records,
      })
      setSuccess('Marks saved successfully.')
      setTick((t) => t + 1)
    } catch (err) {
      setActionError(errorDetail(err, 'Could not save marks. Please try again.'))
    } finally {
      setSaving(false)
    }
  }

  async function handlePublish(body, label) {
    setSuccess('')
    setActionError('')
    setPublishing(true)
    try {
      const res = await api.patch(`/courses/${courseId}/marks/publish`, body)
      setSuccess(`${res.data.published_count} mark(s) published (${label}).`)
      setTick((t) => t + 1)
    } catch (err) {
      setActionError(errorDetail(err, 'Could not publish marks. Please try again.'))
    } finally {
      setPublishing(false)
    }
  }

  const columns = [
    { key: 'roll_number', header: 'Roll number' },
    { key: 'full_name', header: 'Name' },
    {
      key: 'score',
      header: `Obtained (${assessmentType})`,
      render: (row) => (
        <div className="w-32">
          <Input
            type="number"
            step="0.01"
            ariaLabel={`Marks for ${row.full_name}`}
            error={fieldErrors[row.student_id]}
            value={scores[row.student_id] ?? ''}
            onChange={(e) => {
              setScores((prev) => ({ ...prev, [row.student_id]: e.target.value }))
              setSuccess('')
            }}
          />
        </div>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      render: (row) => `${row.total_score} / ${row.total_max_score}`,
    },
    { key: 'percentage', header: 'Percentage', render: (row) => `${row.percentage}%` },
    { key: 'grade', header: 'Grade' },
    {
      key: 'published',
      header: 'Published',
      render: (row) => {
        const marks = row.marks ?? []
        if (marks.length === 0) return '-'
        const published = marks.filter((m) => m.is_published).length
        if (published === marks.length) return 'Published'
        if (published === 0) return 'Unpublished'
        return `${published}/${marks.length} published`
      },
    },
  ]

  const percentageSeries = toSeries(students, 'full_name', 'percentage')
  const busy = saving || publishing

  return (
    <div className="space-y-6">
      <PageHeader title="Marks" />
      <DashboardCard>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <CourseSelect value={courseId} onChange={changeCourse} />
          <Select
            label="Assessment type"
            className="capitalize"
            value={assessmentType}
            onChange={(e) => {
              setAssessmentType(e.target.value)
              setSuccess('')
            }}
          >
            {ASSESSMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
          <Input
            label="Total marks"
            type="number"
            step="0.01"
            value={maxScore}
            error={fieldErrors.maxScore}
            onChange={(e) => {
              setMaxScore(e.target.value)
              setSuccess('')
            }}
          />
        </div>
      </DashboardCard>

      {courseId && (
        <DashboardCard title="Students">
          <ResourceState
            loading={loading}
            error={loadError}
            onRetry={() => setTick((t) => t + 1)}
            skeleton="table"
          >
            <DataTable
              columns={columns}
              data={students.map((s) => ({ ...s, id: s.student_id }))}
              emptyMessage="No students enrolled in this course."
            />
            {students.length > 0 && (
              <div className="mt-4 space-y-2">
                {actionError && (
                  <p
                    role="alert"
                    className="rounded-lg border border-danger-600 bg-danger-50 p-2 text-sm text-danger-800"
                  >
                    {actionError}
                  </p>
                )}
                {success && (
                  <p
                    role="status"
                    className="rounded-lg border border-success-600 bg-success-50 p-2 text-sm text-success-800"
                  >
                    {success}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <SubmitButton type="button" onClick={handleSave} pending={saving} disabled={busy}>
                    Save marks
                  </SubmitButton>
                  <Button
                    variant="secondary"
                    onClick={() => handlePublish({ assessment_type: assessmentType }, assessmentType)}
                    disabled={busy}
                  >
                    {publishing ? 'Publishing...' : 'Publish selected type'}
                  </Button>
                  <Button variant="secondary" onClick={() => handlePublish({}, 'all types')} disabled={busy}>
                    {publishing ? 'Publishing...' : 'Publish all'}
                  </Button>
                </div>
              </div>
            )}
            <div className="mt-4">
              <ChartCard
                title="Percentage by student"
                data={percentageSeries}
                summary={summarizeSeries(percentageSeries)}
                emptyTitle="marks"
              >
                <MarksChart
                  rows={percentageSeries}
                  labelKey="label"
                  series={[{ key: 'value', name: 'Percentage' }]}
                />
              </ChartCard>
            </div>
          </ResourceState>
        </DashboardCard>
      )}
    </div>
  )
}
