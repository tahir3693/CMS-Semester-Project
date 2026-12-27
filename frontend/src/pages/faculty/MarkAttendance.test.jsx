import { fireEvent, render, screen, waitFor } from '@testing-library/react'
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

function today() {
  const n = new Date()
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`
}

async function openRoster() {
  api.get.mockImplementation((url) => {
    if (url === '/faculty/me/courses') {
      return Promise.resolve({ data: [{ id: 5, code: 'CS101', title: 'Intro' }] })
    }
    if (url === '/courses/5/attendance/dates') {
      return Promise.resolve({
        data: [{ attendance_date: '2024-01-09', present_count: 1, absent_count: 1, leave_count: 0 }],
      })
    }
    if (url === '/courses/5/attendance/summary') {
      return Promise.resolve({
        data: {
          course_id: 5,
          total_classes_held: 4,
          students: [
            { student_id: 9, roll_number: 'R-9', full_name: 'Zed Summary', present_count: 3, absent_count: 1, leave_count: 0, total_classes: 4, attendance_percentage: 75 },
          ],
        },
      })
    }
    return Promise.resolve({ data: roster })
  })
  render(<MarkAttendance />, { wrapper: ToastProvider })
  await screen.findByText('CS101 - Intro')
  fireEvent.change(screen.getByLabelText('Course'), { target: { value: '5' } })
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2024-01-10' } })
  await screen.findByText('Ali Khan')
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

  it('shows dates and summary, and picking a date fills the date field', async () => {
    await openRoster()
    expect(await screen.findByText('Zed Summary')).toBeInTheDocument()
    expect(screen.getByText('Attendance 75 percent, Fair')).toBeInTheDocument()
    expect(screen.queryByText('Below 75%')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Edit 9 Jan 2024' }))
    expect(screen.getByLabelText('Date')).toHaveValue('2024-01-09')
  })

  it('shows formatted dates and capitalised status labels', async () => {
    await openRoster()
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

  it('disables Save while saving', async () => {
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
