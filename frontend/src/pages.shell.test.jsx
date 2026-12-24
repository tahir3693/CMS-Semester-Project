import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

// Requests never resolve, so each page stays in its loading state. The test
// only checks which layout the page is rendered in.
vi.mock('./services/api', () => {
  const pending = () => new Promise(() => {})
  return {
    TOKEN_KEY: 'cms_token',
    USER_KEY: 'cms_user',
    default: { get: pending, post: pending, patch: pending, put: pending, delete: pending },
  }
})

import App from './App'
import { AuthProvider } from './context/AuthContext'
import { sidebarItemsFor } from './config/sidebarItems'

const PORTALS = [
  {
    role: 'student',
    base: '/student',
    pages: ['dashboard', 'attendance', 'profile', 'courses', 'timetable', 'results', 'announcements', 'hostel', 'complaints', 'assistant'],
  },
  {
    role: 'faculty',
    base: '/faculty',
    pages: ['dashboard', 'courses', 'attendance', 'marks', 'announcements', 'timetable', 'insights', 'assistant'],
  },
  {
    role: 'hostel_admin',
    base: '/hostel',
    pages: ['dashboard', 'applications', 'rooms', 'allocation', 'complaints', 'announcements'],
  },
]

const CASES = PORTALS.flatMap(({ role, base, pages }) =>
  pages.map((page) => [role, `${base}/${page}`]),
)

function renderAt(role, path) {
  localStorage.setItem('cms_token', 'test-token')
  localStorage.setItem('cms_user', JSON.stringify({ email: `${role}@cms.example.test`, role }))
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('portal child routes render inside PortalShell (Req 6.1)', () => {
  it('covers every sidebar entry of every portal', () => {
    for (const { role, base, pages } of PORTALS) {
      const paths = sidebarItemsFor(role).map((i) => i.path)
      for (const p of paths) expect(pages.map((x) => `${base}/${x}`)).toContain(p)
    }
  })

  it.each(CASES)('%s %s has navbar, sidebar and page inside <main>', (role, path) => {
    const { container } = renderAt(role, path)

    expect(screen.getByTestId('navbar-role')).toBeInTheDocument()
    const sidebar = screen.getByLabelText('Sidebar')
    expect(within(sidebar).getAllByRole('link').length).toBeGreaterThan(0)

    const main = container.querySelector('main')
    expect(main).not.toBeNull()
    expect(main.textContent.trim().length).toBeGreaterThan(0)
    // The page is a descendant of the shell's main element, not a sibling.
    expect(container.querySelectorAll('main')).toHaveLength(1)
    expect(sidebar.contains(main)).toBe(false)
  })
})
