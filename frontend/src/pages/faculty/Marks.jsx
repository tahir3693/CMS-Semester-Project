import { useEffect, useState } from 'react'
import ChartCard from '../../components/charts/ChartCard'
import MarksChart from '../../components/charts/MarksChart'
import CourseSelect from '../../components/CourseSelect'
import DashboardCard from '../../components/DashboardCard'
import DataList from '../../components/DataList'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import SubmitButton from '../../components/SubmitButton'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import Modal from '../../components/ui/Modal'
import Select from '../../components/ui/Select'
import { useToast } from '../../components/ui/Toast'
import api from '../../services/api'
import { summarizeSeries, toSeries, withNumericFields } from '../../utils/chartData'
import { getErrorMessage } from '../../utils/errorMessage'
import { formatLabel } from '../../utils/formatLabel'
import { EMPTY_VALUE, formatPercent, formatScore } from '../../utils/formatNumber'
import Badge from '../../components/ui/Badge'
import ToneBadge from '../../components/ToneBadge'

const ASSESSMENT_TYPES = ['quiz', 'assignment', 'midterm', 'final']

function isNumber(value) {
  return value !== '' && value !== null && value !== undefined && Number.isFinite(Number(value))
}

function publishedInfo(row) {
  const marks = row.marks ?? []
  if (marks.length === 0) return { text: EMPTY_VALUE, tone: null }
  const published = marks.filter((m) => m.is_published).length
  if (published === marks.length) return { text: 'Published', tone: 'success' }
  if (published === 0) return { text: 'Unpublished', tone: 'warning' }
  return { text: `${published}/${marks.length} published`, tone: 'warning' }
}

const publishedLabel = (row) => publishedInfo(row).text

function hasMarks(row) {
  return Number(row.total_max_score) > 0
}

/** Score as a percentage of the total marks, or null when it cannot be computed. */
function scorePercent(raw, total) {
  if (!isNumber(raw) || !isNumber(total) || Number(total) <= 0) return null
  return (Number(raw) / Number(total)) * 100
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
  const [confirmPublishAll, setConfirmPublishAll] = useState(false)
  const toast = useToast()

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
    const errors = validate()
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return
    const records = students
      .filter((s) => scores[s.student_id] !== '' && scores[s.student_id] !== undefined)
      .map((s) => ({ student_id: s.student_id, score: Number(scores[s.student_id]) }))
    if (records.length === 0) {
      toast.error('Enter marks for at least one student.')
      return
    }
    setSaving(true)
    try {
      await api.post(`/courses/${courseId}/marks`, {
        assessment_type: assessmentType,
        max_score: Number(maxScore),
        records,
      })
      toast.success('Marks saved successfully.')
      setTick((t) => t + 1)
    } catch (err) {
      // Entered scores stay in state so the user can retry.
      toast.error(getErrorMessage(err).message)
    } finally {
      setSaving(false)
    }
  }

  async function handlePublish(body, label) {
    setPublishing(true)
    try {
      const res = await api.patch(`/courses/${courseId}/marks/publish`, body)
      toast.success(`${res.data.published_count} mark(s) published (${label}).`)
      setTick((t) => t + 1)
    } catch (err) {
      toast.error(getErrorMessage(err).message)
    } finally {
      setPublishing(false)
    }
  }

  async function confirmPublishAllMarks() {
    setConfirmPublishAll(false)
    await handlePublish({}, 'all types')
  }

  const columns = [
    { key: 'roll_number', header: 'Roll number', sortable: true },
    { key: 'full_name', header: 'Name', sortable: true },
    {
      key: 'score',
      header: `Obtained (${formatLabel(assessmentType)})`,
      searchable: false,
      render: (row) => {
        const pct = scorePercent(scores[row.student_id], maxScore)
        const showTone = pct !== null && !fieldErrors[row.student_id]
        return (
          <div className="w-32 space-y-1">
            <Input
              type="number"
              step="0.01"
              ariaLabel={`Marks for ${row.full_name}`}
              error={fieldErrors[row.student_id]}
              value={scores[row.student_id] ?? ''}
              onChange={(e) => {
                setScores((prev) => ({ ...prev, [row.student_id]: e.target.value }))
              }}
            />
            {showTone && <ToneBadge kind="score" value={pct} />}
          </div>
        )
      },
    },
    {
      key: 'total',
      header: 'Total',
      sortable: true,
      type: 'number',
      sortValue: (row) => Number(row.total_score),
      searchValue: (row) => formatScore(row.total_score, row.total_max_score),
      render: (row) => (
        <span className="whitespace-nowrap tabular-nums">
          {hasMarks(row) ? formatScore(row.total_score, row.total_max_score) : EMPTY_VALUE}
        </span>
      ),
    },
    {
      key: 'percentage',
      header: 'Percentage',
      sortable: true,
      type: 'number',
      sortValue: (row) => Number(row.percentage),
      searchValue: (row) => formatPercent(row.percentage),
      render: (row) =>
        hasMarks(row) ? <ToneBadge kind="score" value={row.percentage} /> : EMPTY_VALUE,
    },
    {
      key: 'grade',
      header: 'Grade',
      sortable: true,
      render: (row) =>
        hasMarks(row) ? <ToneBadge kind="grade" value={row.grade} /> : EMPTY_VALUE,
    },
    {
      key: 'published',
      header: 'Published',
      searchValue: publishedLabel,
      render: (row) => {
        const { text, tone } = publishedInfo(row)
        return tone ? <Badge tone={tone}>{text}</Badge> : text
      },
    },
  ]

  // Percentages arrive as strings ("80.00"); students with no marks are left out of the chart.
  const percentageSeries = toSeries(
    withNumericFields(students.filter(hasMarks), ['percentage']),
    'full_name',
    'percentage',
  )
  const busy = saving || publishing

  return (
    <div className="space-y-6">
      <PageHeader title="Marks" />
      <DashboardCard>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <CourseSelect value={courseId} onChange={changeCourse} />
          <Select
            label="Assessment type"
            value={assessmentType}
            onChange={(e) => {
              setAssessmentType(e.target.value)
            }}
          >
            {ASSESSMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {formatLabel(t)}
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
            <DataList
              columns={columns}
              data={students.map((s) => ({ ...s, id: s.student_id }))}
              emptyMessage="No students enrolled in this course."
              searchLabel="Search students"
            />
            {students.length > 0 && (
              <div className="mt-4 space-y-2">
                <div className="flex flex-wrap gap-2">
                  <SubmitButton type="button" onClick={handleSave} pending={saving} disabled={busy}>
                    Save marks
                  </SubmitButton>
                  <Button
                    variant="secondary"
                    onClick={() => handlePublish({ assessment_type: assessmentType }, formatLabel(assessmentType))}
                    disabled={busy}
                  >
                    {publishing ? 'Publishing...' : 'Publish selected type'}
                  </Button>
                  <Button variant="secondary" onClick={() => setConfirmPublishAll(true)} disabled={busy}>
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

      <Modal
        open={confirmPublishAll}
        onClose={() => setConfirmPublishAll(false)}
        title="Publish all marks?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmPublishAll(false)}>
              Cancel
            </Button>
            <Button onClick={confirmPublishAllMarks}>Confirm publish</Button>
          </>
        }
      >
        <p className="text-sm">
          Marks of every assessment type for this course become visible to students.
        </p>
      </Modal>
    </div>
  )
}
