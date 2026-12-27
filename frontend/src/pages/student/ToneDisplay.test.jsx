import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../services/api'
import Announcements from './Announcements'
import Attendance from './Attendance'
import { AttendanceMeter, MissableValue } from './AttendanceSummary'
import Complaints from './Complaints'
import Dashboard from './Dashboard'
import Hostel from './Hostel'
import Results from './Results'
import ScoreCell, { scorePercent } from './ScoreCell'

vi.mock('../../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))

const tone = (container) => container.querySelector('[data-tone]')?.getAttribute('data-tone')

beforeEach(() => vi.resetAllMocks())

describe('AttendanceMeter', () => {
  it.each([
    [74.99, 'danger', 'Low'],
    [75, 'warning', 'Fair'],
    [85, 'success', 'Good'],
  ])('%s is %s with the text label %s', (value, expected, text) => {
    const { container } = render(<AttendanceMeter value={value} label="CS101 attendance" />)
    expect(tone(container)).toBe(expected)
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'CS101 attendance' })).toBeInTheDocument()
    expect(container.querySelector('.font-semibold').className).toContain(`text-${expected}-700`)
  })
})

describe('MissableValue', () => {
  it.each([
    [0, 'danger', 'None left'],
    [2, 'warning', 'Few left'],
    [3, 'success', 'Safe'],
  ])('%s classes is %s with the text label %s', (value, expected, text) => {
    const { container } = render(<MissableValue value={value} />)
    expect(container.querySelector('.font-semibold').className).toContain(`text-${expected}-700`)
    expect(screen.getByText(text)).toBeInTheDocument()
  })
})

describe('ScoreCell', () => {
  it.each([
    [49.99, 'danger'],
    [50, 'warning'],
    [69.99, 'warning'],
    [70, 'success'],
  ])('a score of %s percent is %s', (pct, expected) => {
    const { container } = render(<ScoreCell score={pct} max={100} />)
    expect(tone(container)).toBe(expected)
  })

  it('formats the score and ignores a zero maximum', () => {
    expect(scorePercent(5, 0)).toBeNull()
    render(<ScoreCell score="22.00" max="30.00" />)
    expect(screen.getByText('22 / 30')).toBeInTheDocument()
  })
})

describe('Attendance page', () => {
  it('shows the overall and per-course attendance with tone and level text', async () => {
    api.get.mockResolvedValue({
      data: {
        overall_attendance_percentage: '74.99',
        courses: [
          { course_id: 1, course_code: 'CS101', course_title: 'Intro', present_count: 3, absent_count: 1, leave_count: 0, total_classes: 4, attendance_percentage: '75.00' },
        ],
      },
    })
    render(<Attendance />)
    expect(await screen.findByText('CS101 - Intro')).toBeInTheDocument()
    expect(screen.getByText('Low')).toBeInTheDocument()
    expect(screen.getByText('Fair')).toBeInTheDocument()
    expect(screen.getAllByRole('progressbar')).toHaveLength(2)
    expect(api.get).toHaveBeenCalledWith('/students/me/attendance', undefined)
  })
})

describe('Results page tones', () => {
  it('colours each result and the course percentage and grade', async () => {
    api.get.mockResolvedValue({
      data: {
        courses: [
          {
            course_id: 1,
            course_code: 'CS101',
            course_title: 'Intro',
            results: [
              { assessment_type: 'final_exam', score: 22, max_score: 30, published_at: '2025-03-12T10:00:00Z' },
            ],
            total_score: '22.00',
            total_max_score: '30.00',
            percentage: '49.5',
            grade: 'F',
          },
        ],
      },
    })
    render(<Results />)
    expect(await screen.findByText('Final Exam')).toBeInTheDocument()
    expect(screen.getAllByText('22 / 30')).toHaveLength(2)
    expect(screen.getAllByText('Total:').length).toBe(1)
    expect(screen.getByText('F · Low')).toBeInTheDocument()
    expect(screen.getByText('49.5% · Low')).toBeInTheDocument()
  })
})

describe('Hostel page labels', () => {
  it('shows the status badge and a formatted room type', async () => {
    api.get.mockResolvedValue({
      data: {
        application: { status: 'in_progress', preferred_room_type: 'double', remarks: null },
        allocation: null,
        can_apply: false,
      },
    })
    render(<Hostel />)
    expect(await screen.findByText('In Progress')).toBeInTheDocument()
    expect(screen.getByText('Preferred room type: Double')).toBeInTheDocument()
  })
})

describe('Complaints priority', () => {
  it('shows a priority badge only when the data has one', async () => {
    api.get.mockResolvedValue({
      data: [{ id: 1, description: 'Leak', status: 'open', priority: 'high', created_at: '2025-03-12T10:00:00Z' }],
    })
    const { container } = render(<Complaints />)
    expect(await screen.findByText('Leak')).toBeInTheDocument()
    expect(screen.getByText('Priority')).toBeInTheDocument()
    expect(container.querySelector('[data-tone="danger"]')).not.toBeNull()
    expect(screen.getByText('12 Mar 2025')).toBeInTheDocument()
  })

  it('omits the priority column when no complaint has one', async () => {
    api.get.mockResolvedValue({
      data: [{ id: 1, description: 'Leak', status: 'open', created_at: '2025-03-12T10:00:00Z' }],
    })
    render(<Complaints />)
    expect(await screen.findByText('Leak')).toBeInTheDocument()
    expect(screen.queryByText('Priority')).not.toBeInTheDocument()
  })
})

describe('Announcements formatting', () => {
  it('shows a formatted category and date', async () => {
    api.get.mockResolvedValue({
      data: [{ id: 1, title: 'Notice', body: 'Hi', category: 'exam_notice', course_code: 'CS101', created_at: '2025-03-12T10:30:00' }],
    })
    render(<Announcements />)
    expect(await screen.findByText('Exam Notice')).toBeInTheDocument()
    expect(screen.getByText('12 Mar 2025, 10:30')).toBeInTheDocument()
  })
})

describe('Dashboard display', () => {
  it('shows a status badge, tone for attendance and no duplicate subtitle', async () => {
    api.get.mockResolvedValue({
      data: {
        profile: { full_name: 'Ali Khan', email: 'a@x.pk', roll_number: 'R-1', program: 'BSSE' },
        enrolled_courses_count: 2,
        overall_attendance_percentage: '85.00',
        latest_results: [
          { course_code: 'CS101', course_title: 'Intro', assessment_type: 'quiz', score: 22, max_score: 30 },
        ],
        latest_announcements: [],
        hostel_application: { status: 'pending' },
      },
    })
    render(<MemoryRouter><Dashboard /></MemoryRouter>)
    expect(await screen.findByText('Pending')).toBeInTheDocument()
    expect(screen.getByText('Quiz')).toBeInTheDocument()
    expect(screen.getByText('22 / 30')).toBeInTheDocument()
    expect(screen.getByText('Good')).toBeInTheDocument()
    expect(screen.queryByText('Student Dashboard')).not.toBeInTheDocument()
    expect(within(screen.getByRole('heading', { level: 1 })).getByText('Dashboard')).toBeInTheDocument()
  })
})
