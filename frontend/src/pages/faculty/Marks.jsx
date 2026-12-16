import { useEffect, useState } from 'react'
import CourseSelect from '../../components/CourseSelect'
import DashboardCard from '../../components/DashboardCard'
import DataTable from '../../components/DataTable'
import ResourceState from '../../components/ResourceState'
import api from '../../services/api'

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
        <div>
          <input
            type="number"
            step="0.01"
            aria-label={`Marks for ${row.full_name}`}
            className="w-24 rounded border px-2 py-1"
            value={scores[row.student_id] ?? ''}
            onChange={(e) => {
              setScores((prev) => ({ ...prev, [row.student_id]: e.target.value }))
              setSuccess('')
            }}
          />
          {fieldErrors[row.student_id] && (
            <p role="alert" className="mt-1 text-xs text-red-700">
              {fieldErrors[row.student_id]}
            </p>
          )}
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

  const busy = saving || publishing

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-900">Marks</h2>
      <DashboardCard>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <CourseSelect value={courseId} onChange={changeCourse} />
          <label className="block text-sm text-gray-700">
            Assessment type
            <select
              className="mt-1 block w-full rounded border px-2 py-1 capitalize"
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
            </select>
          </label>
          <label className="block text-sm text-gray-700">
            Total marks
            <input
              type="number"
              step="0.01"
              className="mt-1 block w-full rounded border px-2 py-1"
              value={maxScore}
              onChange={(e) => {
                setMaxScore(e.target.value)
                setSuccess('')
              }}
            />
            {fieldErrors.maxScore && (
              <span role="alert" className="mt-1 block text-xs text-red-700">
                {fieldErrors.maxScore}
              </span>
            )}
          </label>
        </div>
      </DashboardCard>

      {courseId && (
        <DashboardCard title="Students">
          <ResourceState loading={loading} error={loadError} onRetry={() => setTick((t) => t + 1)}>
            <DataTable
              columns={columns}
              data={students.map((s) => ({ ...s, id: s.student_id }))}
              emptyMessage="No students enrolled in this course."
            />
            {students.length > 0 && (
              <div className="mt-4 space-y-2">
                {actionError && (
                  <p role="alert" className="rounded border border-red-300 bg-red-50 p-2 text-sm text-red-800">
                    {actionError}
                  </p>
                )}
                {success && (
                  <p role="status" className="rounded border border-green-300 bg-green-50 p-2 text-sm text-green-800">
                    {success}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={busy}
                    className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Save marks'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePublish({ assessment_type: assessmentType }, assessmentType)}
                    disabled={busy}
                    className="rounded bg-green-600 px-4 py-2 text-white hover:bg-green-700 disabled:opacity-50"
                  >
                    {publishing ? 'Publishing...' : 'Publish selected type'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePublish({}, 'all types')}
                    disabled={busy}
                    className="rounded bg-green-800 px-4 py-2 text-white hover:bg-green-900 disabled:opacity-50"
                  >
                    {publishing ? 'Publishing...' : 'Publish all'}
                  </button>
                </div>
              </div>
            )}
          </ResourceState>
        </DashboardCard>
      )}
    </div>
  )
}
