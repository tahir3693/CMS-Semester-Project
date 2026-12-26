import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from './services/api'
import { SIDEBAR_ITEMS } from './config/sidebarItems'

import Login from './pages/auth/Login'
import StudentDashboard from './pages/student/Dashboard'
import StudentProfile from './pages/student/Profile'
import StudentCourses from './pages/student/Courses'
import StudentTimetable from './pages/student/Timetable'
import StudentAttendance from './pages/student/Attendance'
import StudentResults from './pages/student/Results'
import StudentAnnouncements from './pages/student/Announcements'
import StudentHostel from './pages/student/Hostel'
import StudentComplaints from './pages/student/Complaints'
import StudentAssistant from './pages/student/Assistant'
import FacultyDashboard from './pages/faculty/Dashboard'
import FacultyCourses from './pages/faculty/Courses'
import FacultyMarkAttendance from './pages/faculty/MarkAttendance'
import FacultyMarks from './pages/faculty/Marks'
import FacultyAnnouncements from './pages/faculty/Announcements'
import FacultyTimetable from './pages/faculty/Timetable'
import FacultyInsights from './pages/faculty/Insights'
import FacultyAssistant from './pages/faculty/Assistant'
import HostelDashboard from './pages/hostel/Dashboard'
import HostelApplications from './pages/hostel/Applications'
import HostelRooms from './pages/hostel/Rooms'
import HostelAllocation from './pages/hostel/Allocation'
import HostelComplaints from './pages/hostel/Complaints'
import HostelAnnouncements from './pages/hostel/Announcements'

vi.mock('./services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))

vi.mock('./context/AuthContext', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, useAuth: () => ({ login: vi.fn(), token: null, role: null }) }
})

beforeEach(() => vi.clearAllMocks())
afterEach(cleanup)

const label = (role, path) => SIDEBAR_ITEMS[role].find((i) => i.path === path)?.label

// [role, path, Component, { empty?: response data for an empty list, fetches?: boolean }]
const PAGES = [
  ['student', '/student/dashboard', StudentDashboard, {}],
  ['student', '/student/profile', StudentProfile, {}],
  ['student', '/student/courses', StudentCourses, { empty: [] }],
  ['student', '/student/timetable', StudentTimetable, { empty: [] }],
  ['student', '/student/attendance', StudentAttendance, { empty: { overall_attendance_percentage: 0, courses: [] } }],
  ['student', '/student/results', StudentResults, { empty: { courses: [] } }],
  ['student', '/student/announcements', StudentAnnouncements, { empty: [] }],
  ['student', '/student/hostel', StudentHostel, {}],
  ['student', '/student/complaints', StudentComplaints, { empty: [] }],
  ['student', '/student/assistant', StudentAssistant, { fetches: false }],
  ['faculty', '/faculty/dashboard', FacultyDashboard, {}],
  ['faculty', '/faculty/courses', FacultyCourses, {}],
  ['faculty', '/faculty/attendance', FacultyMarkAttendance, {}],
  ['faculty', '/faculty/marks', FacultyMarks, {}],
  ['faculty', '/faculty/announcements', FacultyAnnouncements, {}],
  ['faculty', '/faculty/timetable', FacultyTimetable, { empty: [] }],
  ['faculty', '/faculty/insights', FacultyInsights, {}],
  ['faculty', '/faculty/assistant', FacultyAssistant, { fetches: false }],
  ['hostel_admin', '/hostel/dashboard', HostelDashboard, {}],
  ['hostel_admin', '/hostel/applications', HostelApplications, { empty: [] }],
  ['hostel_admin', '/hostel/rooms', HostelRooms, { empty: [] }],
  ['hostel_admin', '/hostel/allocation', HostelAllocation, {}],
  ['hostel_admin', '/hostel/complaints', HostelComplaints, { empty: [] }],
  ['hostel_admin', '/hostel/announcements', HostelAnnouncements, { empty: [] }],
].map(([role, path, Component, opts]) => ({
  name: `${role}${path}`,
  title: label(role, path),
  Component,
  fetches: true,
  ...opts,
}))

const renderPage = (Component) =>
  render(
    <MemoryRouter>
      <Component />
    </MemoryRouter>,
  )

const expectOneTitle = (title) => {
  const headings = screen.getAllByRole('heading', { level: 1 })
  expect(headings).toHaveLength(1)
  expect(headings[0]).toHaveTextContent(new RegExp(`^${title}$`))
}

describe('Login page', () => {
  it('shows exactly one h1 with its own title', () => {
    renderPage(Login)
    expectOneTitle('University CMS Login')
  })
})

describe('sidebar labels exist for every tested page', () => {
  it.each(PAGES.map((p) => [p.name, p.title]))('%s has a sidebar label', (_n, title) => {
    expect(title).toBeTruthy()
  })
})

describe.each(PAGES)('$name page states', ({ title, Component, fetches, empty }) => {
  it('shows one h1 equal to the sidebar label', () => {
    api.get.mockImplementation(() => new Promise(() => {}))
    renderPage(Component)
    expectOneTitle(title)
  })

  if (fetches) {
    it('pending request shows a status region and an aria-hidden skeleton', () => {
      api.get.mockImplementation(() => new Promise(() => {}))
      const { container } = renderPage(Component)
      expectOneTitle(title)
      const statuses = screen.getAllByRole('status')
      expect(statuses.length).toBeGreaterThan(0)
      expect(statuses[0].querySelector('[aria-hidden="true"]')).not.toBeNull()
      expect(container.querySelector('[role="status"] [aria-hidden="true"]')).not.toBeNull()
    })

    it('failing request shows an alert with a Retry button', async () => {
      api.get.mockImplementation(() => Promise.reject({ response: { status: 500, data: {} } }))
      renderPage(Component)
      const alerts = await screen.findAllByRole('alert')
      expect(alerts.length).toBeGreaterThan(0)
      expect(await screen.findByRole('button', { name: 'Retry' })).toBeInTheDocument()
      expectOneTitle(title)
    })
  }

  if (empty !== undefined) {
    it('empty response shows an icon and a message', async () => {
      api.get.mockImplementation(() => Promise.resolve({ data: empty }))
      const { container } = renderPage(Component)
      await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument())
      const icons = container.querySelectorAll('main svg[aria-hidden="true"], svg[aria-hidden="true"]')
      expect(icons.length).toBeGreaterThan(0)
      // An empty-state block: an aria-hidden icon next to a non-empty message paragraph.
      const hasEmptyBlock = [...icons].some((svg) =>
        [...(svg.parentElement?.querySelectorAll('p') ?? [])].some((p) => p.textContent.trim().length > 0),
      )
      expect(hasEmptyBlock).toBe(true)
    })
  }
})
