/**
 * API preservation after the UI redesign.
 * URLs and payloads below were confirmed against `git show HEAD:<page>` (pre-restyle).
 * Validates: Requirements 4.3, 4.7, 4.8, 6.11, 8.6, 9.1, 9.5
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../services/api'
import { AuthProvider } from '../context/AuthContext'
import Login from './auth/Login'
import Attendance from './student/Attendance'
import StudentComplaints from './student/Complaints'
import Marks from './faculty/Marks'
import Applications from './hostel/Applications'
import DataTable from '../components/DataTable'
import ChatAssistant from '../components/ChatAssistant'
import SubmitButton from '../components/SubmitButton'

vi.mock('../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
  TOKEN_KEY: 'cms_token',
  USER_KEY: 'cms_user',
}))

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
})

describe('API calls keep original URLs and payloads', () => {
  it('Login posts /auth/login with { email, password }', async () => {
    api.post.mockResolvedValue({ data: { access_token: 't', role: 'student' } })
    render(
      <MemoryRouter>
        <AuthProvider>
          <Login />
        </AuthProvider>
      </MemoryRouter>,
    )
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith('/auth/login', { email: 'a@b.com', password: 'secret' }),
    )
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('student Attendance GETs /students/me/attendance and shows same cell text', async () => {
    api.get.mockResolvedValue({
      data: {
        overall_attendance_percentage: 80,
        courses: [
          {
            course_id: 1,
            course_code: 'CS101',
            course_title: 'Intro',
            present_count: 8,
            absent_count: 1,
            leave_count: 1,
            total_classes: 10,
            attendance_percentage: 80,
          },
        ],
      },
    })
    render(<Attendance />)
    expect(await screen.findByText('CS101 - Intro')).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith('/students/me/attendance', undefined)
    expect(api.get).toHaveBeenCalledTimes(1)
    expect(screen.getAllByText('80.00%').length).toBeGreaterThan(0)
  })

  it('student Complaints submit POSTs /students/me/complaints with { description }', async () => {
    api.get.mockResolvedValue({ data: [] })
    api.post.mockResolvedValue({ data: {} })
    render(<StudentComplaints />)
    await screen.findByText('You have not submitted any complaints.')
    expect(api.get).toHaveBeenCalledWith('/students/me/complaints', undefined)
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Broken tap' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit complaint' }))
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith('/students/me/complaints', { description: 'Broken tap' }),
    )
  })

  it('faculty Marks save POSTs /courses/{id}/marks with the original payload', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/faculty/me/courses') {
        return Promise.resolve({ data: [{ id: 7, code: 'CS101', title: 'Intro' }] })
      }
      if (url === '/courses/7/marks') {
        return Promise.resolve({
          data: {
            students: [
              {
                student_id: 11,
                roll_number: 'R-1',
                full_name: 'Ali Khan',
                marks: [],
                total_score: 0,
                total_max_score: 0,
                percentage: 0,
                grade: 'F',
              },
            ],
          },
        })
      }
      return Promise.resolve({ data: [] })
    })
    api.post.mockResolvedValue({ data: {} })
    render(<Marks />)
    const select = await screen.findByLabelText('Course')
    await screen.findByRole('option', { name: 'CS101 - Intro' })
    fireEvent.change(select, { target: { value: '7' } })
    await screen.findByText('Ali Khan')
    expect(api.get).toHaveBeenCalledWith('/courses/7/marks')
    fireEvent.change(screen.getByLabelText('Total marks'), { target: { value: '20' } })
    fireEvent.change(screen.getByLabelText('Marks for Ali Khan'), { target: { value: '15' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save marks' }))
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith('/courses/7/marks', {
        assessment_type: 'quiz',
        max_score: 20,
        records: [{ student_id: 11, score: 15 }],
      }),
    )
  })

  it('hostel Applications approve PATCHes /hostel/applications/{id} with { status: "approved" }', async () => {
    const row = {
      id: 5,
      student_full_name: 'Sara Ahmed',
      student_roll_number: 'R-2',
      status: 'pending',
      rejection_reason: null,
      submitted_at: '2024-01-02T10:00:00Z',
    }
    api.get.mockResolvedValue({ data: [row] })
    api.patch.mockResolvedValue({ data: { ...row, status: 'approved' } })
    render(<Applications />)
    await screen.findByText('Sara Ahmed')
    expect(api.get).toHaveBeenCalledWith('/hostel/applications', undefined)
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith('/hostel/applications/5', { status: 'approved' }),
    )
  })
})

describe('DataTable styling and content', () => {
  const columns = [
    { key: 'name', header: 'Name' },
    { key: 'score', header: 'Score', render: (r) => `${r.score}%` },
  ]
  const data = [
    { id: 1, name: 'Ali', score: 90 },
    { id: 2, name: 'Sara', score: 70 },
  ]

  it('has scroll wrapper, neutral header, dividers and hover rows', () => {
    const { container } = render(<DataTable columns={columns} data={data} />)
    const wrapper = container.firstChild
    expect(wrapper).toHaveClass('overflow-x-auto')
    expect(container.querySelector('thead')).toHaveClass('bg-neutral-50')
    expect(container.querySelector('table')).toHaveClass('divide-y')
    expect(container.querySelector('tbody')).toHaveClass('divide-y')
    container.querySelectorAll('tbody tr').forEach((tr) => expect(tr).toHaveClass('hover:bg-neutral-50'))
  })

  it('renders the same cell text, headers and empty message', () => {
    const { container, rerender } = render(<DataTable columns={columns} data={data} />)
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Name', 'Score'])
    const cells = [...container.querySelectorAll('tbody td')].map((td) => td.textContent)
    expect(cells).toEqual(['Ali', '90%', 'Sara', '70%'])
    rerender(<DataTable columns={columns} data={[]} emptyMessage="Nothing here" />)
    expect(screen.getByText('Nothing here')).toBeInTheDocument()
  })
})

describe('ChatAssistant', () => {
  it('sends the same request and styles user and assistant bubbles differently', async () => {
    api.post.mockResolvedValue({ data: { answer: 'You are at 80%.', fallback: false } })
    render(<ChatAssistant />)
    fireEvent.change(screen.getByLabelText('Question'), { target: { value: 'My attendance?' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/ai/ask', { question: 'My attendance?' }))
    const answer = await screen.findByText('You are at 80%.')
    const userText = screen.getByText('My attendance?')
    expect(userText).toHaveClass('bg-primary-600', 'text-white')
    const assistantBubble = answer.parentElement
    expect(assistantBubble).toHaveClass('bg-neutral-100', 'text-neutral-900')
    expect(assistantBubble).not.toHaveClass('bg-primary-600')
    expect(userText.className).not.toBe(assistantBubble.className)
  })
})

describe('SubmitButton', () => {
  it('uses primary classes when idle', () => {
    render(<SubmitButton>Save</SubmitButton>)
    const btn = screen.getByRole('button', { name: 'Save' })
    expect(btn).toHaveClass('bg-primary-600', 'text-white')
    expect(btn).toHaveAttribute('type', 'submit')
    expect(btn).not.toBeDisabled()
    expect(btn.querySelector('svg')).toBeNull()
  })

  it('shows a spinner and the pending label while pending', () => {
    render(
      <SubmitButton pending pendingLabel="Saving now...">
        Save
      </SubmitButton>,
    )
    const btn = screen.getByRole('button', { name: 'Saving now...' })
    expect(btn).toBeDisabled()
    expect(btn).toHaveAttribute('aria-busy', 'true')
    expect(btn).toHaveClass('bg-primary-600')
    expect(within(btn).queryByText('Save')).toBeNull()
    expect(btn.querySelector('svg.animate-spin')).not.toBeNull()
  })
})
