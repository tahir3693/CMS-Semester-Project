import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../services/api'
import { ToastProvider } from '../../components/ui/Toast'
import { UNKNOWN_MESSAGE } from '../../utils/errorMessage'
import Announcements from './Announcements'
import Complaints from './Complaints'
import Courses from './Courses'
import Hostel from './Hostel'
import Profile from './Profile'
import Results from './Results'
import Timetable from './Timetable'

vi.mock('../../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))

const profile = {
  full_name: 'Ali Khan',
  email: 'ali@example.com',
  roll_number: 'R-1',
  program: 'BSSE',
  phone: '0300',
  address: 'Old street',
}

beforeEach(() => vi.resetAllMocks())

describe('Profile page', () => {
  it('sends only phone and address on save', async () => {
    api.get.mockResolvedValue({ data: profile })
    api.patch.mockResolvedValue({ data: { ...profile, phone: '0311' } })
    render(<Profile />)
    const phone = await screen.findByLabelText('Phone')
    fireEvent.change(phone, { target: { value: '0311' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith('/students/me', { phone: '0311', address: 'Old street' }),
    )
    expect(await screen.findByText('Profile saved successfully.')).toBeInTheDocument()
  })

  it('disables Save while saving', async () => {
    api.get.mockResolvedValue({ data: profile })
    let resolve
    api.patch.mockReturnValue(new Promise((r) => (resolve = r)))
    render(<Profile />)
    await screen.findByLabelText('Phone')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    const btn = await screen.findByRole('button', { name: 'Saving...' })
    expect(btn).toBeDisabled()
    resolve({ data: profile })
    expect(await screen.findByRole('button', { name: 'Save' })).not.toBeDisabled()
  })

  it('shows the error detail and keeps entered values', async () => {
    api.get.mockResolvedValue({ data: profile })
    api.patch.mockRejectedValue({ response: { status: 422, data: { detail: 'Phone is invalid' } } })
    render(<Profile />)
    const phone = await screen.findByLabelText('Phone')
    fireEvent.change(phone, { target: { value: 'bad' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Phone is invalid')).toBeInTheDocument()
    expect(screen.getByLabelText('Phone')).toHaveValue('bad')
    expect(screen.getByLabelText('Address')).toHaveValue('Old street')
  })
})

describe('Results page', () => {
  it('shows the empty state when courses is empty', async () => {
    api.get.mockResolvedValue({ data: { courses: [] } })
    render(<Results />)
    expect(await screen.findByText('No results have been published yet.')).toBeInTheDocument()
  })

  it('renders course results', async () => {
    api.get.mockResolvedValue({
      data: {
        courses: [
          {
            course_id: 1,
            course_code: 'CS101',
            course_title: 'Intro',
            results: [{ assessment_type: 'midterm', score: 40, max_score: 50 }],
            total_score: 40,
            total_max_score: 50,
            percentage: '80.00',
            grade: 'A',
          },
        ],
      },
    })
    render(<Results />)
    expect(await screen.findByText('CS101 - Intro')).toBeInTheDocument()
    expect(screen.getByText('Midterm')).toBeInTheDocument()
    expect(screen.getAllByText('40 / 50')).toHaveLength(2)
    expect(screen.getAllByText('80% · Good').length).toBeGreaterThan(0)
    expect(screen.getByText('A · Good')).toBeInTheDocument()
  })
})

describe('Hostel page', () => {
  it('hides the form when can_apply is false', async () => {
    api.get.mockResolvedValue({ data: { application: null, allocation: null, can_apply: false } })
    render(<Hostel />)
    expect(await screen.findByText('No application submitted')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Submit application' })).not.toBeInTheDocument()
  })

  it('shows the form when can_apply is true', async () => {
    api.get.mockResolvedValue({ data: { application: null, allocation: null, can_apply: true } })
    render(<Hostel />)
    expect(await screen.findByRole('button', { name: 'Submit application' })).toBeInTheDocument()
  })

  it('shows room and bed with an allocation', async () => {
    api.get.mockResolvedValue({
      data: {
        application: { status: 'approved', preferred_room_type: 'single', remarks: null },
        allocation: { room_number: 'A-101', bed_label: 'B1' },
        can_apply: false,
      },
    })
    render(<Hostel />)
    expect(await screen.findByText('Room number: A-101')).toBeInTheDocument()
    expect(screen.getByText('Bed: B1')).toBeInTheDocument()
    expect(screen.queryByText('No application submitted')).not.toBeInTheDocument()
  })
})

describe('Courses page', () => {
  it('renders enrolled courses', async () => {
    api.get.mockResolvedValue({ data: [{ id: 1, code: 'CS101', title: 'Intro', faculty_full_name: 'Dr. Sara' }] })
    render(<Courses />)
    expect(await screen.findByText('CS101')).toBeInTheDocument()
    expect(screen.getByText('Dr. Sara')).toBeInTheDocument()
  })

  it('shows the empty state', async () => {
    api.get.mockResolvedValue({ data: [] })
    render(<Courses />)
    expect(await screen.findByText('You are not enrolled in any courses.')).toBeInTheDocument()
  })
})

describe('Timetable page', () => {
  it('groups slots by day', async () => {
    api.get.mockResolvedValue({
      data: [
        { day_of_week: 'monday', start_time: '09:00:00', end_time: '10:00:00', course_code: 'CS101', course_title: 'Intro' },
      ],
    })
    render(<Timetable />)
    expect(await screen.findByText('Monday')).toBeInTheDocument()
    expect(screen.getByText('09:00 - 10:00')).toBeInTheDocument()
    expect(screen.getByText('CS101 - Intro')).toBeInTheDocument()
  })

  it('shows the empty state', async () => {
    api.get.mockResolvedValue({ data: [] })
    render(<Timetable />)
    expect(await screen.findByText('No timetable slots are scheduled for you.')).toBeInTheDocument()
  })
})

describe('Announcements page', () => {
  it('renders announcements', async () => {
    api.get.mockResolvedValue({
      data: [{ id: 1, title: 'Exam notice', body: 'Bring ID', course_code: null, created_at: '2025-01-01T10:00:00Z' }],
    })
    render(<Announcements />)
    expect(await screen.findByText('Exam notice')).toBeInTheDocument()
    expect(screen.getByText('Bring ID')).toBeInTheDocument()
  })

  it('shows the empty state', async () => {
    api.get.mockResolvedValue({ data: [] })
    render(<Announcements />)
    expect(await screen.findByText('No announcements.')).toBeInTheDocument()
  })
})

describe('Complaints page', () => {
  it('renders existing complaints with status', async () => {
    api.get.mockResolvedValue({
      data: [{ id: 1, description: 'Leaking tap', status: 'in_progress', created_at: '2025-01-01T10:00:00Z' }],
    })
    render(<Complaints />)
    expect(await screen.findByText('Leaking tap')).toBeInTheDocument()
    expect(screen.getByText('In Progress')).toBeInTheDocument()
  })

  it('shows the empty state', async () => {
    api.get.mockResolvedValue({ data: [] })
    render(<Complaints />)
    expect(await screen.findByText('You have not submitted any complaints.')).toBeInTheDocument()
  })

  it('keeps the description when the server returns 409', async () => {
    api.get.mockResolvedValue({ data: [] })
    api.post.mockRejectedValue({ response: { status: 409, data: { detail: 'No active hostel allocation' } } })
    render(
      <ToastProvider>
        <Complaints />
      </ToastProvider>,
    )
    const box = await screen.findByLabelText('Description')
    fireEvent.change(box, { target: { value: 'Broken window' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit complaint' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(UNKNOWN_MESSAGE)
    expect(api.post).toHaveBeenCalledWith('/students/me/complaints', { description: 'Broken window' })
    expect(screen.getByLabelText('Description')).toHaveValue('Broken window')
  })
})
