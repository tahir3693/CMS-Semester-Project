import { useEffect, useState } from 'react'
import ChartCard from '../../components/charts/ChartCard'
import MarksChart from '../../components/charts/MarksChart'
import CourseSelect from '../../components/CourseSelect'
import DashboardCard from '../../components/DashboardCard'
import DataList from '../../components/DataList'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import StatusBadge from '../../components/StatusBadge'
import Select from '../../components/ui/Select'
import api from '../../services/api'
import { ATTENDANCE_THRESHOLDS } from '../../config/toneThresholds'
import { summarizeSeries, toSeries, withNumericFields } from '../../utils/chartData'
import { formatLabel } from '../../utils/formatLabel'
import { formatPercent } from '../../utils/formatNumber'
import ToneBadge from '../../components/ToneBadge'
import AttendanceCell, { isBelowAttendanceThreshold } from './AttendanceCell'

const STATUS_OPTIONS = ['Normal', 'Needs Attention', 'At Risk']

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

  const lowAttendance = rows.filter((s) => isBelowAttendanceThreshold(s.attendance_percentage))
  // The API sends percentages as strings ("75.00"); charts need numbers.
  const numericRows = withNumericFields(rows, ['attendance_percentage', 'average_marks_percentage'])
  const attendanceSeries = toSeries(numericRows, 'full_name', 'attendance_percentage')
  const marksSeries = toSeries(numericRows, 'full_name', 'average_marks_percentage')
  const chartRows = numericRows
    .filter((s) => s.attendance_percentage !== null || s.average_marks_percentage !== null)
    .map((s) => ({
      name: s.full_name,
      attendance: s.attendance_percentage ?? undefined,
      marks: s.average_marks_percentage ?? undefined,
    }))
  const chartSummary = `Attendance: ${summarizeSeries(attendanceSeries) || 'no data.'} Average marks: ${summarizeSeries(marksSeries) || 'no data.'}`

  const columns = [
    { key: 'roll_number', header: 'Roll number', sortable: true },
    { key: 'full_name', header: 'Name', sortable: true },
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
      searchValue: (row) => formatPercent(row.attendance_percentage),
    },
    {
      key: 'average_marks_percentage',
      header: 'Average marks %',
      sortable: true,
      type: 'number',
      render: (row) =>
        row.average_marks_percentage == null ? (
          formatPercent(null)
        ) : (
          <ToneBadge kind="score" value={row.average_marks_percentage} />
        ),
      searchValue: (row) => formatPercent(row.average_marks_percentage),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (row) => <StatusBadge status={row.status} />,
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader title="Insights" />
      <DashboardCard>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <CourseSelect
            value={courseId}
            onChange={(id) => {
              setCourseId(id)
              setStatusFilter('')
            }}
          />
          <Select label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {formatLabel(s)}
              </option>
            ))}
          </Select>
        </div>
      </DashboardCard>

      {courseId && (
        <DashboardCard title="Student performance">
          <ResourceState
            loading={loading}
            error={error}
            onRetry={() => setTick((t) => t + 1)}
            skeleton="table"
          >
            {lowAttendance.length > 0 && (
              <div
                role="note"
                className="mb-4 rounded-lg border border-danger-500 bg-danger-50 p-3 text-sm text-danger-800 dark:bg-danger-900 dark:text-danger-100"
              >
                <p className="font-medium">
                  Below {ATTENDANCE_THRESHOLDS.danger}% attendance ({lowAttendance.length})
                </p>
                <ul className="mt-1 list-inside list-disc break-words">
                  {lowAttendance.map((s) => (
                    <li key={s.id}>
                      {s.full_name} ({formatPercent(s.attendance_percentage)})
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <DataList
              columns={columns}
              searchLabel="Search students"
              data={rows}
              emptyMessage={
                students.length === 0
                  ? 'No students enrolled in this course.'
                  : 'No students match the selected status.'
              }
            />
            <p className="mt-3 text-sm text-neutral-600">
              Decision support only. Review each student before taking any action.
            </p>
            <div className="mt-4">
              <ChartCard
                title="Attendance and average marks"
                data={chartRows}
                summary={chartSummary}
                emptyTitle="performance data"
              >
                <MarksChart
                  rows={chartRows}
                  labelKey="name"
                  series={[
                    { key: 'attendance', name: 'Attendance %' },
                    { key: 'marks', name: 'Average marks %' },
                  ]}
                />
              </ChartCard>
            </div>
          </ResourceState>
        </DashboardCard>
      )}
    </div>
  )
}
