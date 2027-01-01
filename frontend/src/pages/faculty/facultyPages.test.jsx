import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../services/api'
import StatusBadge from '../../components/StatusBadge'
import { ToastProvider } from '../../components/ui/Toast'
import Courses from './Courses'
import Marks from './Marks'
import Announcements from './Announcements'
import Timetable from './Timetable'
import Insights from './Insights'
import MarkAttendance from './MarkAttendance'
import AttendanceCell, { isBelowAttendanceThreshold } from './AttendanceCell'
import { ATTENDANCE_THRESHOLDS } from '../../config/toneThresholds'

vi.mock('../../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))

afterEach(cleanup)
beforeEach(() => vi.clearAllMocks())

const COURSES = [{ id: 5, code: 'CS101', title: 'Intro' }]
const httpError = (status, detail) => ({ response: { status, data: detail ? { detail } : {} } })

/** Route GETs by URL; routes may be a value, or a function returning a promise. */
function mockGet(routes) {
  api.get.mockImplementation((url) => {
    const hit = routes[url]
    if (hit === undefined) return Promise.resolve({ data: [] })
    if (hit instanceof Error || hit?.response) return Promise.reject(hit)
    return Promise.resolve({ data: hit })
  })
}

async function pickCourse() {
  await screen.findByText('CS101 - Intro')
  fireEvent.change(screen.getByLabelText('Course'), { target: { value: '5' } })
}

// ------------------------------------------------------------ StatusBadge

describe('StatusBadge performance statuses (Req 14.12)', () => {
  it.each(['Normal', 'Needs Attention', 'At Risk'])('renders %s with its own style', (status) => {
    render(<StatusBadge status={status} />)
    const badge = screen.getByText(status)
    expect(badge).toHaveAttribute('data-status', status)
    expect(badge.className).not.toContain('bg-gray-100')
  })
})

// --------------------------------------------------------- AttendanceCell
describe('AttendanceCell below-threshold badge', () => {
  const below = `Below ${ATTENDANCE_THRESHOLDS.danger}%`
  it('flags 74.99 as below the threshold with a text label', () => {
    render(<AttendanceCell value={74.99} showBar label="Attendance" />)
    expect(screen.getByText(below)).toBeInTheDocument()
    expect(screen.getByText('Attendance 75 percent, Low')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Attendance' })).toHaveAttribute('aria-valuenow', '75')
  })
  it('does not flag exactly 75', () => {
    render(<AttendanceCell value={75} />)
    expect(screen.queryByText(below)).not.toBeInTheDocument()
    expect(screen.getByText('Attendance 75 percent, Fair')).toBeInTheDocument()
  })
  it('treats missing values as not below and shows a dash', () => {
    expect(isBelowAttendanceThreshold(null)).toBe(false)
    expect(isBelowAttendanceThreshold('74.99')).toBe(true)
    expect(isBelowAttendanceThreshold('75.00')).toBe(false)
    render(<AttendanceCell value={null} />)
    expect(screen.getByText('\u2014')).toBeInTheDocument()
  })
})

// ---------------------------------------------------------------- Courses

describe('Courses page', () => {
  const students = [
    { student_id: 1, roll_number: 'R-1', full_name: 'Ali Khan', email: 'ali@x.edu', program: 'BSSE', semester: 7 },
    { student_id: 2, roll_number: 'R-2', full_name: 'Sara Ahmed', email: 'sara@x.edu', program: 'BSSE', semester: null },
  ]

  it('shows a loading state, then the class list', async () => {
    mockGet({ '/faculty/me/courses': COURSES, '/courses/5/students': students })
    render(<Courses />)
    expect(screen.getByRole('status')).toHaveTextContent(/loading/i)
    await pickCourse()
    expect(await screen.findByText('Ali Khan')).toBeInTheDocument()
    expect(screen.getByText('Sara Ahmed')).toBeInTheDocument()
  })

  it('shows a permission message and no data on 403', async () => {
    mockGet({ '/faculty/me/courses': COURSES, '/courses/5/students': httpError(403) })
    render(<Courses />)
    await pickCourse()
    expect(await screen.findByText(/do not have permission/i)).toBeInTheDocument()
    expect(screen.queryByText('Ali Khan')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument()
  })

  it('shows an error with Retry on 500 and Retry reloads', async () => {
    let calls = 0
    api.get.mockImplementation((url) => {
      if (url === '/faculty/me/courses') return Promise.resolve({ data: COURSES })
      calls += 1
      return calls === 1 ? Promise.reject(httpError(500)) : Promise.resolve({ data: students })
    })
    render(<Courses />)
    await pickCourse()
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('Ali Khan')).toBeInTheDocument()
  })
})

// ------------------------------------------------------------ MarkAttendance

describe('MarkAttendance page states', () => {
  it('shows a permission message and no course list on 403', async () => {
    mockGet({ '/faculty/me/courses': httpError(403) })
    render(<MarkAttendance />)
    expect(await screen.findByText(/do not have permission/i)).toBeInTheDocument()
    expect(screen.queryByLabelText('Course')).not.toBeInTheDocument()
  })
})

// ------------------------------------------------------------------ Marks

describe('Marks page', () => {
  const marksData = {
    course_id: 5,
    students: [
      {
        student_id: 1, roll_number: 'R-1', full_name: 'Ali Khan',
        marks: [{ assessment_type: 'quiz', score: '8.00', max_score: '10.00', is_published: false, published_at: null }],
        total_score: '8.00', total_max_score: '10.00', percentage: '80.00', grade: 'A',
      },
      {
        student_id: 2, roll_number: 'R-2', full_name: 'Sara Ahmed',
        marks: [], total_score: '0.00', total_max_score: '0.00', percentage: '0.00', grade: 'F',
      },
    ],
  }
  const routes = { '/faculty/me/courses': COURSES, '/courses/5/marks': marksData }
  it('draws the percentage chart from strings, leaving out students without marks', async () => {
    mockGet(routes)
    render(<Marks />, { wrapper: ToastProvider })
    await pickCourse()
    await screen.findByText('Ali Khan')
    expect(screen.getByText('Ali Khan: 80%.')).toBeInTheDocument()
    expect(screen.queryByText('No marks yet.')).not.toBeInTheDocument()
  })

  async function openMarks() {
    mockGet(routes)
    render(<Marks />, { wrapper: ToastProvider })
    await pickCourse()
    await screen.findByText('Ali Khan')
  }

  it('shows 403 without any student data', async () => {
    mockGet({ ...routes, '/courses/5/marks': httpError(403) })
    render(<Marks />, { wrapper: ToastProvider })
    await pickCourse()
    expect(await screen.findByText(/do not have permission/i)).toBeInTheDocument()
    expect(screen.queryByText('Ali Khan')).not.toBeInTheDocument()
  })

  it('prefills scores and total marks and shows grade and published state', async () => {
    await openMarks()
    await waitFor(() => expect(screen.getByLabelText('Marks for Ali Khan')).toHaveValue(8))
    expect(screen.getByLabelText('Marks for Sara Ahmed')).toHaveValue(null)
    expect(screen.getByLabelText('Total marks')).toHaveValue(10)
    expect(screen.getByText('Grade A, Good')).toBeInTheDocument()
    expect(screen.getByText('Unpublished').className).toContain('bg-warning-100')
  })

  it('shows totals as obtained / total and a dash when no marks exist', async () => {
    await openMarks()
    expect(screen.getByText('8 / 10')).toBeInTheDocument()
    // Entered-score badge and course percentage badge.
    expect(screen.getAllByText('Score 80 percent, Good')).toHaveLength(2)
    expect(screen.queryByText('Grade F, Low')).not.toBeInTheDocument()
  })

  it('highlights low entered scores with a text label', async () => {
    await openMarks()
    fireEvent.change(screen.getByLabelText('Marks for Sara Ahmed'), { target: { value: '4.9' } })
    expect(await screen.findByText('Score 49 percent, Low')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Marks for Sara Ahmed'), { target: { value: '5' } })
    expect(await screen.findByText('Score 50 percent, Fair')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Marks for Sara Ahmed'), { target: { value: '7' } })
    expect(await screen.findByText('Score 70 percent, Good')).toBeInTheDocument()
  })

  it('shows formatted assessment type labels and keeps raw option values', async () => {
    await openMarks()
    const option = screen.getByRole('option', { name: 'Midterm' })
    expect(option).toHaveValue('midterm')
    expect(screen.getByText('Obtained (Quiz)')).toBeInTheDocument()
  })

  it('shows a field error and sends no request when a score exceeds total', async () => {
    await openMarks()
    fireEvent.change(screen.getByLabelText('Marks for Sara Ahmed'), { target: { value: '11' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save marks' }))
    expect(await screen.findByText(/cannot exceed total marks/i)).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('shows a field error and sends no request for a negative score', async () => {
    await openMarks()
    fireEvent.change(screen.getByLabelText('Marks for Sara Ahmed'), { target: { value: '-1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save marks' }))
    expect(await screen.findByText(/cannot be below 0/i)).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('shows a total marks error and sends no request when total is empty', async () => {
    await openMarks()
    fireEvent.change(screen.getByLabelText('Total marks'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save marks' }))
    expect(await screen.findByText(/Total marks must be greater than 0/i)).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('disables the buttons while saving and shows a success message', async () => {
    await openMarks()
    let resolve
    api.post.mockReturnValue(new Promise((r) => (resolve = r)))
    fireEvent.change(screen.getByLabelText('Marks for Sara Ahmed'), { target: { value: '9' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save marks' }))
    expect(await screen.findByRole('button', { name: 'Saving...' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Publish all' })).toBeDisabled()
    resolve({ data: {} })
    expect(await screen.findByText('Marks saved successfully.')).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith('/courses/5/marks', {
      assessment_type: 'quiz',
      max_score: 10,
      records: [
        { student_id: 1, score: 8 },
        { student_id: 2, score: 9 },
      ],
    })
  })

  it('keeps entered values and shows the error when saving fails', async () => {
    await openMarks()
    fireEvent.change(screen.getByLabelText('Marks for Sara Ahmed'), { target: { value: '7' } })
    api.post.mockRejectedValue(httpError(422, 'Conflict while saving'))
    fireEvent.click(screen.getByRole('button', { name: 'Save marks' }))
    expect(await screen.findByText('Conflict while saving')).toBeInTheDocument()
    expect(screen.getByLabelText('Marks for Sara Ahmed')).toHaveValue(7)
    expect(screen.getByLabelText('Marks for Ali Khan')).toHaveValue(8)
  })

  it('publishes the selected type and shows the published count', async () => {
    await openMarks()
    api.patch.mockResolvedValue({ data: { course_id: 5, published_count: 3 } })
    fireEvent.click(screen.getByRole('button', { name: 'Publish selected type' }))
    expect(await screen.findByText(/3 mark\(s\) published/)).toBeInTheDocument()
    expect(api.patch).toHaveBeenCalledWith('/courses/5/marks/publish', { assessment_type: 'quiz' })
  })

  it('publishes all types with an empty body', async () => {
    await openMarks()
    api.patch.mockResolvedValue({ data: { course_id: 5, published_count: 0 } })
    fireEvent.click(screen.getByRole('button', { name: 'Publish all' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirm publish' }))
    expect(await screen.findByText(/0 mark\(s\) published/)).toBeInTheDocument()
    expect(api.patch).toHaveBeenCalledWith('/courses/5/marks/publish', {})
  })
})

// ---------------------------------------------------------- Announcements

describe('Announcements page', () => {
  const routes = {
    '/faculty/me/courses': COURSES,
    '/courses/5/announcements': [
      { id: 1, course_id: 5, title: 'Quiz Monday', body: 'Bring a pen', created_at: '2024-01-10T09:00:00Z', posted_by_user_id: 2 },
    ],
  }

  async function openPage() {
    mockGet(routes)
    render(<Announcements />, { wrapper: ToastProvider })
    await pickCourse()
    await screen.findByText('Quiz Monday')
  }

  it('shows 403 without announcements', async () => {
    mockGet({ ...routes, '/courses/5/announcements': httpError(403) })
    render(<Announcements />, { wrapper: ToastProvider })
    await pickCourse()
    expect(await screen.findAllByText(/do not have permission/i)).not.toHaveLength(0)
    expect(screen.queryByText('Quiz Monday')).not.toBeInTheDocument()
  })

  it('shows validation errors and sends no request for empty fields', async () => {
    await openPage()
    fireEvent.click(screen.getByRole('button', { name: 'Post announcement' }))
    expect(await screen.findByText('Title is required.')).toBeInTheDocument()
    expect(screen.getByText('Body is required.')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('disables the button while posting, then shows success and clears the form', async () => {
    await openPage()
    let resolve
    api.post.mockReturnValue(new Promise((r) => (resolve = r)))
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: ' Hello ' } })
    fireEvent.change(screen.getByLabelText('Body'), { target: { value: 'World' } })
    fireEvent.click(screen.getByRole('button', { name: 'Post announcement' }))
    expect(await screen.findByRole('button', { name: 'Posting...' })).toBeDisabled()
    resolve({ data: {} })
    expect(await screen.findByText('Announcement posted successfully.')).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith('/courses/5/announcements', { title: 'Hello', body: 'World' })
    expect(screen.getByLabelText('Title')).toHaveValue('')
  })

  it('keeps the entered values when posting fails', async () => {
    await openPage()
    api.post.mockRejectedValue(httpError(500))
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Keep me' } })
    fireEvent.change(screen.getByLabelText('Body'), { target: { value: 'Body text' } })
    fireEvent.click(screen.getByRole('button', { name: 'Post announcement' }))
    expect(await screen.findByText(/Something went wrong on our side/)).toBeInTheDocument()
    expect(screen.getByLabelText('Title')).toHaveValue('Keep me')
    expect(screen.getByLabelText('Body')).toHaveValue('Body text')
  })
})

// -------------------------------------------------------------- Timetable

describe('Timetable page', () => {
  const slot = (id, day, start, end, code) => ({
    slot_id: id, course_id: id, course_code: code, course_title: `Title ${code}`,
    day_of_week: day, start_time: start, end_time: end,
  })

  it('lists slots in weekday order, sorted by start time', async () => {
    mockGet({
      '/faculty/me/timetable': [
        slot(1, 'Wednesday', '10:00:00', '11:00:00', 'WED1'),
        slot(2, 'Monday', '12:00:00', '13:00:00', 'MON2'),
        slot(3, 'Monday', '08:00:00', '09:00:00', 'MON1'),
      ],
    })
    render(<Timetable />)
    await screen.findByText('MON1 - Title MON1')
    const rows = screen.getAllByRole('row').slice(1).map((r) => r.textContent)
    expect(rows).toHaveLength(3)
    expect(rows[0]).toContain('MON1')
    expect(rows[1]).toContain('MON2')
    expect(rows[2]).toContain('WED1')
    expect(screen.getByText(/08:00 - 09:00/)).toBeInTheDocument()
  })

  it('shows an empty message when there are no slots', async () => {
    mockGet({ '/faculty/me/timetable': [] })
    render(<Timetable />)
    expect(await screen.findByText(/No teaching slots/i)).toBeInTheDocument()
  })

  it('shows 403 without slots', async () => {
    mockGet({ '/faculty/me/timetable': httpError(403) })
    render(<Timetable />)
    expect(await screen.findByText(/do not have permission/i)).toBeInTheDocument()
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument()
  })
})

// --------------------------------------------------------------- Insights

describe('Insights page', () => {
  const performance = {
    course_id: 5,
    students: [
      { student_id: 1, roll_number: 'R-1', full_name: 'Ali Khan', attendance_percentage: '90.00', average_marks_percentage: '85.00', status: 'Normal' },
      { student_id: 2, roll_number: 'R-2', full_name: 'Sara Ahmed', attendance_percentage: '60.00', average_marks_percentage: '30.00', status: 'At Risk' },
      { student_id: 3, roll_number: 'R-3', full_name: 'Omar Raza', attendance_percentage: null, average_marks_percentage: null, status: 'Normal' },
    ],
  }
  const routes = { '/faculty/me/courses': COURSES, '/courses/5/performance': performance }

  it('shows percentages, N/A for missing values and status badges', async () => {
    mockGet(routes)
    render(<Insights />)
    await pickCourse()
    expect(await screen.findByText('Ali Khan')).toBeInTheDocument()
    expect(screen.getByText('Attendance 90 percent, Good')).toBeInTheDocument()
    expect(screen.getAllByText('\u2014')).toHaveLength(2)
    const badge = screen.getAllByText('At Risk').find((el) => el.tagName === 'SPAN')
    expect(badge).toHaveAttribute('data-status', 'At Risk')
  })

  it('lists students below the attendance threshold', async () => {
    mockGet(routes)
    render(<Insights />)
    await pickCourse()
    const note = await screen.findByRole('note')
    expect(note).toHaveTextContent(`Below ${ATTENDANCE_THRESHOLDS.danger}% attendance (1)`)
    expect(within(note).getByText(/Sara Ahmed/)).toBeInTheDocument()
    expect(within(note).queryByText(/Ali Khan/)).not.toBeInTheDocument()
    expect(screen.getAllByText(`Below ${ATTENDANCE_THRESHOLDS.danger}%`)).toHaveLength(1)
  })

  it('draws the chart from percentage strings sent by the API', async () => {
    mockGet(routes)
    render(<Insights />)
    await pickCourse()
    await screen.findByText('Ali Khan')
    expect(screen.getByText(/Attendance: Ali Khan: 90%, Sara Ahmed: 60%\./)).toBeInTheDocument()
    expect(screen.getByText(/Average marks: Ali Khan: 85%, Sara Ahmed: 30%\./)).toBeInTheDocument()
    expect(screen.queryByText('No performance data yet.')).not.toBeInTheDocument()
  })
  it('filters rows by status', async () => {
    mockGet(routes)
    render(<Insights />)
    await pickCourse()
    await screen.findByText('Ali Khan')
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'At Risk' } })
    expect(screen.getByText('Sara Ahmed')).toBeInTheDocument()
    expect(screen.queryByText('Ali Khan')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'Needs Attention' } })
    expect(screen.getByText(/No students match/i)).toBeInTheDocument()
  })

  it('shows 403 without student data', async () => {
    mockGet({ ...routes, '/courses/5/performance': httpError(403) })
    render(<Insights />)
    await pickCourse()
    expect(await screen.findByText(/do not have permission/i)).toBeInTheDocument()
    expect(screen.queryByText('Ali Khan')).not.toBeInTheDocument()
  })

  it('shows an error with Retry on a server error', async () => {
    mockGet({ ...routes, '/courses/5/performance': httpError(500) })
    render(<Insights />)
    await pickCourse()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument())
  })
})
