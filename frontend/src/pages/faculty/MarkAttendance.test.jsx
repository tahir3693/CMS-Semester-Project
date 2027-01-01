import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../services/api'
import { ToastProvider } from '../../components/ui/Toast'
import MarkAttendance from './MarkAttendance'

vi.mock('../../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))

const roster = {
  students: [
    { student_id: 1, roll_number: 'R-1', full_name: 'Ali Khan', status: 'absent' },
    { student_id: 2, roll_number: 'R-2', full_name: 'Sara Ahmed', status: null },
  ],
}

const DATES = [
  { attendance_date: '2024-01-09', present_count: 1, absent_count: 1, leave_count: 0 },
]

function today() {
  const n = new Date()
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`
}

function mockApi({ rosterData = roster, dates = DATES, percentage = 75 } = {}) {
  api.get.mockImplementation((url) => {
    if (url === '/faculty/me/courses') {
      return Promise.resolve({ data: [{ id: 5, code: 'CS101', title: 'Intro' }] })
    }
    if (url === '/courses/5/attendance/dates') return Promise.resolve({ data: dates })
    if (url === '/courses/5/attendance/summary') {
      return Promise.resolve({
        data: {
          course_id: 5,
          total_classes_held: 4,
          students: [
            {
              student_id: 9,
              roll_number: 'R-9',
              full_name: 'Zed Summary',
              present_count: 3,
              absent_count: 1,
              leave_count: 0,
              total_classes: 4,
              attendance_percentage: percentage,
            },
          ],
        },
      })
    }
    return Promise.resolve({ data: rosterData })
  })
}

async function openCourse(options) {
  mockApi(options)
  render(<MarkAttendance />, { wrapper: ToastProvider })
  await screen.findByText('CS101 - Intro')
  fireEvent.change(screen.getByLabelText('Course'), { target: { value: '5' } })
}

async function openRoster(options) {
  await openCourse(options)
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2024-01-10' } })
  await screen.findByText('Ali Khan')
}

const overviewToggle = () => screen.getByRole('button', { name: /Attendance overview/ })
async function openOverview() {
  if (overviewToggle().getAttribute('aria-expanded') === 'false') fireEvent.click(overviewToggle())
  await screen.findByText('Zed Summary')
}

const radio = (studentId, status) =>
  document.querySelector(`input[name="status-${studentId}"][value="${status}"]`)

describe('Faculty MarkAttendance page', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sets today as the max date', async () => {
    api.get.mockResolvedValue({ data: [] })
    render(<MarkAttendance />, { wrapper: ToastProvider })
    expect(await screen.findByLabelText('Date')).toHaveAttribute('max', today())
  })

  it('shows dates and summary, and Edit fills the date field', async () => {
    await openRoster()
    await openOverview()
    expect(screen.getByText('Attendance 75 percent, Fair')).toBeInTheDocument()
    expect(screen.queryByText('Below 75%')).not.toBeInTheDocument()
    const edit = screen.getByRole('button', { name: 'Edit attendance for 9 Jan 2024' })
    expect(edit).toHaveTextContent(/^Edit$/)
    fireEvent.click(edit)
    expect(screen.getByLabelText('Date')).toHaveValue('2024-01-09')
  })

  it('shows formatted dates and capitalised status labels', async () => {
    await openRoster()
    await openOverview()
    expect(screen.getByText('9 Jan 2024')).toBeInTheDocument()
    expect(screen.getAllByLabelText('Present').length).toBeGreaterThan(0)
    expect(screen.getAllByLabelText('Absent').length).toBeGreaterThan(0)
    expect(screen.getAllByLabelText('Leave').length).toBeGreaterThan(0)
  })

  it('preselects the saved status and defaults to present', async () => {
    await openRoster()
    expect(radio(1, 'absent')).toBeChecked()
    expect(radio(2, 'present')).toBeChecked()
  })

  it('disables Save while saving and shows a clear success toast', async () => {
    await openRoster()
    let resolve
    api.post.mockReturnValue(new Promise((r) => (resolve = r)))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    const btn = await screen.findByRole('button', { name: 'Saving...' })
    expect(btn).toBeDisabled()
    resolve({ data: {} })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled())
    expect(api.post).toHaveBeenCalledWith('/courses/5/attendance', {
      attendance_date: '2024-01-10',
      records: [
        { student_id: 1, status: 'absent' },
        { student_id: 2, status: 'present' },
      ],
    })
    expect(
      await screen.findByText('Attendance saved for CS101 on 10 Jan 2024: 1 present, 1 absent, 0 leave.'),
    ).toBeInTheDocument()
  })

  it('shows the error and keeps selected values when saving fails', async () => {
    await openRoster()
    fireEvent.click(radio(2, 'leave'))
    api.post.mockRejectedValue({ response: { status: 422, data: { detail: 'Date is invalid' } } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Date is invalid')).toBeInTheDocument()
    expect(radio(2, 'leave')).toBeChecked()
    expect(radio(1, 'absent')).toBeChecked()
  })
})

describe('MarkAttendance layout', () => {
  beforeEach(() => vi.clearAllMocks())

  it('puts the roster before the overview, collapsed while there is a roster', async () => {
    await openRoster()
    const rosterHeading = screen.getByRole('heading', { name: 'Roster' })
    expect(
      rosterHeading.compareDocumentPosition(overviewToggle()) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(overviewToggle()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Zed Summary')).not.toBeInTheDocument()
    fireEvent.click(overviewToggle())
    expect(overviewToggle()).toHaveAttribute('aria-expanded', 'true')
    expect(await screen.findByText('Zed Summary')).toBeInTheDocument()
  })

  it('opens the overview by default when there is no roster to mark', async () => {
    await openCourse()
    expect(overviewToggle()).toHaveAttribute('aria-expanded', 'true')
    expect(await screen.findByText('Zed Summary')).toBeInTheDocument()
  })

  it('opens the overview by default when the roster is empty', async () => {
    await openCourse({ rosterData: { students: [] } })
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2024-01-10' } })
    expect(await screen.findByText('No students enrolled in this course.')).toBeInTheDocument()
    expect(overviewToggle()).toHaveAttribute('aria-expanded', 'true')
  })

  it('labels a recorded date as editing and an unrecorded one as new', async () => {
    await openRoster()
    expect(screen.getByText('Editing attendance for 10 Jan 2024')).toBeInTheDocument()
  })

  it('labels a date without records as new attendance', async () => {
    await openRoster({
      rosterData: {
        students: [{ student_id: 1, roll_number: 'R-1', full_name: 'Ali Khan', status: null }],
      },
      dates: [],
    })
    expect(screen.getByText('New attendance for 10 Jan 2024')).toBeInTheDocument()
  })

  it('Edit sets the date and scrolls to the roster', async () => {
    const scrollIntoView = vi.fn()
    window.HTMLElement.prototype.scrollIntoView = scrollIntoView
    await openRoster()
    await openOverview()
    fireEvent.click(screen.getByRole('button', { name: 'Edit attendance for 9 Jan 2024' }))
    expect(screen.getByLabelText('Date')).toHaveValue('2024-01-09')
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalled())
    delete window.HTMLElement.prototype.scrollIntoView
  })

  it('shows only the 5 most recent dates until Show all is used', async () => {
    const dates = Array.from({ length: 7 }, (_, i) => ({
      attendance_date: `2024-01-${String(i + 1).padStart(2, '0')}`,
      present_count: 1,
      absent_count: 0,
      leave_count: 0,
    }))
    await openRoster({ dates })
    await openOverview()
    expect(screen.getAllByRole('button', { name: /^Edit attendance for/ })).toHaveLength(5)
    expect(screen.getByText('7 Jan 2024')).toBeInTheDocument()
    expect(screen.queryByText('1 Jan 2024')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show all (7)' }))
    expect(screen.getAllByRole('button', { name: /^Edit attendance for/ })).toHaveLength(7)
    fireEvent.click(screen.getByRole('button', { name: 'Show recent 5' }))
    expect(screen.getAllByRole('button', { name: /^Edit attendance for/ })).toHaveLength(5)
  })

  it('has no Show all toggle for 5 dates or fewer', async () => {
    await openRoster()
    await openOverview()
    expect(screen.queryByRole('button', { name: /Show all/ })).not.toBeInTheDocument()
  })
})

describe('MarkAttendance roster tools', () => {
  beforeEach(() => vi.clearAllMocks())

  const counter = () => screen.getByRole('status')

  it('shows a live counter of present, absent and leave', async () => {
    await openRoster()
    expect(counter()).toHaveTextContent('1 present, 1 absent, 0 leave')
    fireEvent.click(radio(2, 'leave'))
    expect(counter()).toHaveTextContent('0 present, 1 absent, 1 leave')
  })

  it('Mark all present and Mark all absent update every student and the counter', async () => {
    await openRoster()
    fireEvent.click(screen.getByRole('button', { name: 'Mark all absent' }))
    expect(radio(1, 'absent')).toBeChecked()
    expect(radio(2, 'absent')).toBeChecked()
    expect(counter()).toHaveTextContent('0 present, 2 absent, 0 leave')
    fireEvent.click(screen.getByRole('button', { name: 'Mark all present' }))
    expect(radio(1, 'present')).toBeChecked()
    expect(radio(2, 'present')).toBeChecked()
    expect(counter()).toHaveTextContent('2 present, 0 absent, 0 leave')
  })

  it('Reset restores the loaded statuses', async () => {
    await openRoster()
    const reset = screen.getByRole('button', { name: 'Reset' })
    expect(reset).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Mark all present' }))
    expect(reset).toBeEnabled()
    fireEvent.click(reset)
    expect(radio(1, 'absent')).toBeChecked()
    expect(radio(2, 'present')).toBeChecked()
    expect(counter()).toHaveTextContent('1 present, 1 absent, 0 leave')
    expect(reset).toBeDisabled()
  })

  it('saves what the bulk buttons set', async () => {
    await openRoster()
    api.post.mockResolvedValue({ data: {} })
    fireEvent.click(screen.getByRole('button', { name: 'Mark all absent' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.post).toHaveBeenCalled())
    expect(api.post.mock.calls[0][1].records).toEqual([
      { student_id: 1, status: 'absent' },
      { student_id: 2, status: 'absent' },
    ])
  })

  it('uses green, red and amber for present, absent and leave', async () => {
    await openRoster()
    expect(radio(1, 'present').className).toContain('accent-success-600')
    expect(radio(1, 'absent').className).toContain('accent-danger-600')
    expect(radio(1, 'leave').className).toContain('accent-warning-500')
    const statusText = within(counter())
    expect(statusText.getByText('1 present').className).toContain('text-success-800')
    expect(statusText.getByText('1 absent').className).toContain('text-danger-800')
    expect(statusText.getByText('0 leave').className).toContain('text-warning-800')
  })
})

describe('MarkAttendance unsaved changes', () => {
  beforeEach(() => vi.clearAllMocks())

  it('asks before switching date when statuses were changed, and can keep editing', async () => {
    await openRoster()
    fireEvent.click(radio(2, 'leave'))
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2024-01-11' } })
    expect(await screen.findByText('Discard unsaved changes?')).toBeInTheDocument()
    expect(screen.getByLabelText('Date')).toHaveValue('2024-01-10')
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }))
    expect(screen.queryByText('Discard unsaved changes?')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Date')).toHaveValue('2024-01-10')
    expect(radio(2, 'leave')).toBeChecked()
  })

  it('switches date after the changes are discarded', async () => {
    await openRoster()
    fireEvent.click(radio(2, 'leave'))
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2024-01-11' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Discard changes' }))
    expect(screen.getByLabelText('Date')).toHaveValue('2024-01-11')
  })

  it('asks before switching course', async () => {
    await openRoster()
    fireEvent.click(radio(2, 'leave'))
    fireEvent.change(screen.getByLabelText('Course'), { target: { value: '' } })
    expect(await screen.findByText('Discard unsaved changes?')).toBeInTheDocument()
    expect(screen.getByLabelText('Course')).toHaveValue('5')
  })

  it('does not ask when nothing changed', async () => {
    await openRoster()
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2024-01-11' } })
    expect(screen.queryByText('Discard unsaved changes?')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Date')).toHaveValue('2024-01-11')
  })

  it('does not ask again after a successful save', async () => {
    await openRoster()
    api.post.mockResolvedValue({ data: {} })
    fireEvent.click(radio(2, 'leave'))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.post).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument())
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2024-01-11' } })
    expect(screen.queryByText('Discard unsaved changes?')).not.toBeInTheDocument()
  })

  it('registers a beforeunload warning only while there are unsaved changes', async () => {
    const add = vi.spyOn(window, 'addEventListener')
    await openRoster()
    expect(add.mock.calls.some(([type]) => type === 'beforeunload')).toBe(false)
    fireEvent.click(radio(2, 'leave'))
    expect(add.mock.calls.some(([type]) => type === 'beforeunload')).toBe(true)
    add.mockRestore()
  })
})

describe('MarkAttendance chart', () => {
  beforeEach(() => vi.clearAllMocks())

  it('renders attendance by student from percentage strings sent by the API', async () => {
    await openCourse({ percentage: '75.00' })
    expect(await screen.findByText('Zed Summary: 75%.')).toBeInTheDocument()
    expect(screen.queryByText('No attendance data yet.')).not.toBeInTheDocument()
  })
})
