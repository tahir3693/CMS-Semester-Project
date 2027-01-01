import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import AttendanceChart from '../../components/charts/AttendanceChart'
import ChartCard from '../../components/charts/ChartCard'
import DashboardCard from '../../components/DashboardCard'
import DataList from '../../components/DataList'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import SubmitButton from '../../components/SubmitButton'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Input from '../../components/ui/Input'
import Modal from '../../components/ui/Modal'
import Radio from '../../components/ui/Radio'
import Select from '../../components/ui/Select'
import { useToast } from '../../components/ui/Toast'
import { ATTENDANCE_THRESHOLDS } from '../../config/toneThresholds'
import useApiResource from '../../hooks/useApiResource'
import useUnsavedChangesGuard from '../../hooks/useUnsavedChangesGuard'
import api from '../../services/api'
import { summarizeSeries, toSeries, withNumericFields } from '../../utils/chartData'
import { getErrorMessage } from '../../utils/errorMessage'
import { formatLabel } from '../../utils/formatLabel'
import { EMPTY_VALUE, formatDate } from '../../utils/formatNumber'
import AttendanceCell, { isBelowAttendanceThreshold } from './AttendanceCell'

const STATUSES = ['present', 'absent', 'leave']
const RECENT_DATES = 5

// Present green, Absent red, Leave amber: the same tones as toneThresholds and Badge.
const STATUS_STYLES = {
  present: { accent: 'accent-success-600', text: 'text-success-800 dark:text-success-100' },
  absent: { accent: 'accent-danger-600', text: 'text-danger-800 dark:text-danger-100' },
  leave: { accent: 'accent-warning-500', text: 'text-warning-800 dark:text-warning-100' },
}

const countColumn = (key, header, status) => ({
  key,
  header,
  sortable: true,
  type: 'number',
  render: (row) => (
    <span className={`tabular-nums ${status ? `font-medium ${STATUS_STYLES[status].text}` : ''}`}>
      {row[key] ?? EMPTY_VALUE}
    </span>
  ),
})

function todayString() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function countStatuses(roster, statuses) {
  const counts = { present: 0, absent: 0, leave: 0 }
  for (const s of roster) {
    const status = statuses[s.student_id]
    if (status in counts) counts[status] += 1
  }
  return counts
}

/** Live counter text, e.g. "8 present, 1 absent, 1 leave". */
function StatusCounter({ counts }) {
  return (
    <p role="status" aria-live="polite" className="text-sm font-medium">
      {STATUSES.map((status, i) => (
        <span key={status}>
          {i > 0 && ', '}
          <span className={STATUS_STYLES[status].text}>
            {counts[status]} {status}
          </span>
        </span>
      ))}
    </p>
  )
}

export default function MarkAttendance() {
  const courses = useApiResource('/faculty/me/courses')
  const [courseId, setCourseId] = useState('')
  const [date, setDate] = useState('')
  const [roster, setRoster] = useState([])
  const [statuses, setStatuses] = useState({})
  const [baseline, setBaseline] = useState({})
  const [rosterLoading, setRosterLoading] = useState(false)
  const [rosterError, setRosterError] = useState(null)
  const [rosterTick, setRosterTick] = useState(0)
  const [saving, setSaving] = useState(false)
  const toast = useToast()
  const [dates, setDates] = useState([])
  const [summary, setSummary] = useState(null)
  const [overviewLoading, setOverviewLoading] = useState(false)
  const [overviewError, setOverviewError] = useState(null)
  const [overviewTick, setOverviewTick] = useState(0)
  const [overviewOverride, setOverviewOverride] = useState(null)
  const [showAllDates, setShowAllDates] = useState(false)
  const [scrollTick, setScrollTick] = useState(0)
  const rosterRef = useRef(null)
  const today = todayString()

  const dirty = roster.some((s) => statuses[s.student_id] !== baseline[s.student_id])
  const { guard, pending, keepEditing, discard } = useUnsavedChangesGuard(dirty)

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
      setBaseline({})
      return undefined
    }
    let cancelled = false
    setRosterLoading(true)
    setRosterError(null)
    api
      .get(`/courses/${courseId}/attendance`, { params: { date } })
      .then((res) => {
        if (cancelled) return
        const students = res.data.students ?? []
        setRoster(students)
        // Recorded statuses are loaded as they are; students without one default to present.
        const initial = {}
        for (const s of students) initial[s.student_id] = s.status ?? 'present'
        setStatuses(initial)
        setBaseline(initial)
      })
      .catch((err) => {
        if (!cancelled) {
          setRoster([])
          setStatuses({})
          setBaseline({})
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

  // Scroll to the roster after "Edit" selects a date.
  useEffect(() => {
    if (scrollTick === 0) return
    const el = rosterRef.current
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [scrollTick])

  const selectedCourse = (courses.data ?? []).find((c) => String(c.id) === String(courseId))
  const counts = countStatuses(roster, statuses)
  const recorded =
    roster.some((s) => s.status != null) || dates.some((d) => d.attendance_date === date)

  function changeCourse(value) {
    guard(() => {
      setCourseId(value)
      setOverviewOverride(null)
      setShowAllDates(false)
    })
  }

  function changeDate(value) {
    guard(() => setDate(value))
  }

  function editDate(value) {
    guard(() => {
      setDate(value)
      setScrollTick((t) => t + 1)
    })
  }

  async function handleSave() {
    setSaving(true)
    try {
      await api.post(`/courses/${courseId}/attendance`, {
        attendance_date: date,
        records: roster.map((s) => ({ student_id: s.student_id, status: statuses[s.student_id] })),
      })
      const where = selectedCourse ? ` for ${selectedCourse.code}` : ''
      toast.success(
        `Attendance saved${where} on ${formatDate(date)}: ${counts.present} present, ${counts.absent} absent, ${counts.leave} leave.`,
      )
      setBaseline(statuses)
      setOverviewTick((t) => t + 1)
    } catch (err) {
      toast.error(getErrorMessage(err).message)
    } finally {
      setSaving(false)
    }
  }

  function setStatus(studentId, status) {
    setStatuses((prev) => ({ ...prev, [studentId]: status }))
  }

  function markAll(status) {
    const next = {}
    for (const s of roster) next[s.student_id] = status
    setStatuses(next)
  }

  const columns = [
    { key: 'roll_number', header: 'Roll number', sortable: true },
    { key: 'full_name', header: 'Name', sortable: true },
    {
      key: 'status',
      header: 'Status',
      searchable: false,
      render: (row) => (
        <div className="flex gap-3">
          {STATUSES.map((status) => (
            <Radio
              key={status}
              label={formatLabel(status)}
              name={`status-${row.student_id}`}
              value={status}
              className={STATUS_STYLES[status].accent}
              labelClassName={STATUS_STYLES[status].text}
              checked={statuses[row.student_id] === status}
              onChange={() => setStatus(row.student_id, status)}
            />
          ))}
        </div>
      ),
    },
  ]

  const sortedDates = [...dates].sort((a, b) =>
    String(b.attendance_date).localeCompare(String(a.attendance_date)),
  )
  const visibleDates = showAllDates ? sortedDates : sortedDates.slice(0, RECENT_DATES)

  const dateColumns = [
    {
      key: 'attendance_date',
      header: 'Date',
      sortable: true,
      render: (row) => formatDate(row.attendance_date),
      searchValue: (row) => formatDate(row.attendance_date),
    },
    countColumn('present_count', 'Present', 'present'),
    countColumn('absent_count', 'Absent', 'absent'),
    countColumn('leave_count', 'Leave', 'leave'),
    {
      key: 'select',
      header: 'Action',
      searchable: false,
      render: (row) => (
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Edit attendance for ${formatDate(row.attendance_date)}`}
          onClick={() => editDate(row.attendance_date)}
        >
          Edit
        </Button>
      ),
    },
  ]

  const summaryColumns = [
    { key: 'roll_number', header: 'Roll number', sortable: true },
    { key: 'full_name', header: 'Name', sortable: true },
    countColumn('present_count', 'Present', 'present'),
    countColumn('absent_count', 'Absent', 'absent'),
    countColumn('leave_count', 'Leave', 'leave'),
    countColumn('total_classes', 'Total'),
    {
      key: 'attendance_percentage',
      header: 'Attendance %',
      sortable: true,
      type: 'number',
      render: (row) => (
        <AttendanceCell
          value={row.attendance_percentage}
          showBar
          label={`Attendance for ${row.full_name}`}
        />
      ),
    },
  ]

  const belowCount = (summary?.students ?? []).filter((s) =>
    isBelowAttendanceThreshold(s.attendance_percentage),
  ).length
  // The API sends percentages as strings ("75.00"); the chart needs numbers.
  const attendanceSeries = toSeries(
    withNumericFields(summary?.students ?? [], ['attendance_percentage']),
    'full_name',
    'attendance_percentage',
  )

  // The roster is the main task. The overview starts open only when there is nothing to mark.
  const rosterExpected = Boolean(courseId && date && (rosterLoading || roster.length > 0))
  const overviewOpen = overviewOverride ?? !rosterExpected
  const OverviewIcon = overviewOpen ? ChevronDown : ChevronRight

  return (
    <div className="space-y-6">
      <PageHeader title="Mark Attendance" />
      <ResourceState
        loading={courses.loading}
        error={courses.error}
        onRetry={courses.reload}
        skeleton="form"
      >
        <DashboardCard>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select label="Course" value={courseId} onChange={(e) => changeCourse(e.target.value)}>
              <option value="">Select a course</option>
              {(courses.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} - {c.title}
                </option>
              ))}
            </Select>
            <Input
              label="Date"
              type="date"
              value={date}
              max={today}
              onChange={(e) => changeDate(e.target.value)}
            />
          </div>
        </DashboardCard>

        {courseId && date && (
          <div ref={rosterRef} className="scroll-mt-4">
            <DashboardCard title="Roster">
              <ResourceState
                loading={rosterLoading}
                error={rosterError}
                onRetry={() => setRosterTick((t) => t + 1)}
                skeleton="table"
              >
                {roster.length > 0 && (
                  <div className="mb-4 space-y-3">
                    <p className="font-medium text-neutral-900">
                      {recorded
                        ? `Editing attendance for ${formatDate(date)}`
                        : `New attendance for ${formatDate(date)}`}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" size="sm" onClick={() => markAll('present')}>
                        Mark all present
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => markAll('absent')}>
                        Mark all absent
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setStatuses(baseline)}
                        disabled={!dirty}
                      >
                        Reset
                      </Button>
                    </div>
                  </div>
                )}
                <DataList
                  columns={columns}
                  searchLabel="Search roster"
                  data={roster.map((s) => ({ ...s, id: s.student_id }))}
                  emptyMessage="No students enrolled in this course."
                />
                {roster.length > 0 && (
                  <div className="sticky bottom-0 z-10 mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200 bg-surface py-3">
                    <div className="space-y-0.5">
                      <StatusCounter counts={counts} />
                      {dirty && <p className="text-xs text-warning-800 dark:text-warning-100">Unsaved changes</p>}
                    </div>
                    <SubmitButton type="button" onClick={handleSave} pending={saving}>
                      Save
                    </SubmitButton>
                  </div>
                )}
              </ResourceState>
            </DashboardCard>
          </div>
        )}

        {courseId && (
          <Card>
            <h3 className="text-lg font-semibold text-neutral-900">
              <button
                type="button"
                aria-expanded={overviewOpen}
                aria-controls="attendance-overview"
                onClick={() => setOverviewOverride(!overviewOpen)}
                className="flex w-full items-center gap-2 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
              >
                <OverviewIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
                Attendance overview
              </button>
            </h3>
            {overviewOpen && (
              <div id="attendance-overview" className="mt-3">
                <ResourceState
                  loading={overviewLoading}
                  error={overviewError}
                  onRetry={() => setOverviewTick((t) => t + 1)}
                  skeleton="table"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-medium text-neutral-700">Recorded dates</h4>
                    {sortedDates.length > RECENT_DATES && (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-expanded={showAllDates}
                        onClick={() => setShowAllDates((v) => !v)}
                      >
                        {showAllDates ? `Show recent ${RECENT_DATES}` : `Show all (${sortedDates.length})`}
                      </Button>
                    )}
                  </div>
                  <DataList
                    columns={dateColumns}
                    searchLabel="Search recorded dates"
                    searchable={showAllDates}
                    data={visibleDates.map((d) => ({ ...d, id: d.attendance_date }))}
                    emptyMessage="No attendance recorded yet."
                  />
                  <div className="mb-2 mt-4 flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-medium text-neutral-700">
                      Summary ({summary?.total_classes_held ?? 0} classes held)
                    </h4>
                    {belowCount > 0 && (
                      <Badge tone="danger">
                        {belowCount} below {ATTENDANCE_THRESHOLDS.danger}%
                      </Badge>
                    )}
                  </div>
                  <DataList
                    columns={summaryColumns}
                    searchLabel="Search attendance summary"
                    data={(summary?.students ?? []).map((s) => ({ ...s, id: s.student_id }))}
                    emptyMessage="No students enrolled in this course."
                  />
                  <div className="mt-4">
                    <ChartCard
                      title="Attendance by student"
                      data={attendanceSeries}
                      summary={summarizeSeries(attendanceSeries)}
                      emptyTitle="attendance data"
                    >
                      <AttendanceChart rows={attendanceSeries} labelKey="label" valueKey="value" />
                    </ChartCard>
                  </div>
                </ResourceState>
              </div>
            )}
          </Card>
        )}
      </ResourceState>

      <Modal
        open={pending !== null}
        onClose={keepEditing}
        title="Discard unsaved changes?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={keepEditing}>
              Keep editing
            </Button>
            <Button variant="danger" onClick={discard}>
              Discard changes
            </Button>
          </>
        }
      >
        <p className="text-sm">
          The attendance you changed has not been saved. If you continue, those changes are lost.
        </p>
      </Modal>
    </div>
  )
}
