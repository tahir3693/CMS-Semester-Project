import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import Sidebar from './components/Sidebar'
import ResourceState from './components/ResourceState'
import useApiResource from './hooks/useApiResource'
import { sidebarItemsFor } from './config/sidebarItems'
import api, { TOKEN_KEY, USER_KEY } from './services/api'

afterEach(cleanup)

// ---------------------------------------------------------------- Sidebar

function SidebarHarness({ role, initial }) {
  function Where() {
    const loc = useLocation()
    return <div data-testid="where">{loc.pathname}</div>
  }
  return (
    <MemoryRouter initialEntries={[initial]}>
      <Sidebar items={sidebarItemsFor(role)} />
      <Where />
      <Routes>
        <Route path="*" element={null} />
      </Routes>
    </MemoryRouter>
  )
}

describe('Sidebar entries per role (Req 14.2-14.4)', () => {
  it.each([
    ['student', ['Dashboard', 'Profile', 'Courses', 'Timetable', 'Attendance', 'Results', 'Announcements', 'Hostel', 'Complaints', 'Assistant']],
    ['faculty', ['Dashboard', 'Courses', 'Mark Attendance', 'Marks', 'Announcements', 'Timetable', 'Insights', 'Assistant']],
    ['hostel_admin', ['Dashboard', 'Applications', 'Rooms', 'Allocation', 'Complaints', 'Announcements']],
  ])('%s sees %j', (role, labels) => {
    render(<SidebarHarness role={role} initial="/" />)
    const shown = screen.getAllByRole('link').map((a) => a.textContent)
    expect(shown).toEqual(labels)
  })
})

describe('Sidebar active entry and navigation (Req 14.5, 14.6)', () => {
  it('marks only the entry matching the current route', () => {
    render(<SidebarHarness role="student" initial="/student/attendance" />)
    expect(screen.getByRole('link', { name: 'Attendance' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current')
  })

  it('navigates client-side on click and moves the active mark', async () => {
    const reloadMarker = {}
    window.__marker = reloadMarker
    render(<SidebarHarness role="faculty" initial="/faculty/dashboard" />)
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')

    await userEvent.click(screen.getByRole('link', { name: 'Mark Attendance' }))

    expect(screen.getByTestId('where')).toHaveTextContent('/faculty/attendance')
    expect(screen.getByRole('link', { name: 'Mark Attendance' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current')
    // same window object: no full page reload happened
    expect(window.__marker).toBe(reloadMarker)
    delete window.__marker
  })
})

// ------------------------------------------------- useApiResource + errors

function respondWith(handler) {
  api.defaults.adapter = async (config) => {
    const out = handler(config)
    if (out.status >= 200 && out.status < 300) {
      return { data: out.data, status: out.status, statusText: 'OK', headers: {}, config }
    }
    const err = new Error(`status ${out.status}`)
    err.isAxiosError = true
    err.config = config
    err.response = { status: out.status, data: out.data ?? {}, headers: {}, config }
    throw err
  }
}

function Probe({ url = '/things' }) {
  const { data, loading, error, reload } = useApiResource(url)
  return (
    <ResourceState loading={loading} error={error} onRetry={reload}>
      <div data-testid="ok">{data?.name}</div>
    </ResourceState>
  )
}

describe('useApiResource with ResourceState (Req 13.1-13.4)', () => {
  const originalAdapter = api.defaults.adapter
  const originalLocation = window.location

  beforeEach(() => {
    localStorage.clear()
  })
  afterEach(() => {
    api.defaults.adapter = originalAdapter
    vi.unstubAllGlobals()
    window.history.pushState({}, '', '/')
  })

  it('shows a loading indicator, then the data on success', async () => {
    respondWith(() => ({ status: 200, data: { name: 'Widget' } }))
    render(<Probe />)
    expect(screen.getByRole('status')).toHaveTextContent(/loading/i)
    expect(await screen.findByTestId('ok')).toHaveTextContent('Widget')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('shows an error with Retry on 5xx and Retry repeats the request', async () => {
    let calls = 0
    respondWith(() => {
      calls += 1
      return calls === 1 ? { status: 500 } : { status: 200, data: { name: 'Recovered' } }
    })
    render(<Probe />)
    const retry = await screen.findByRole('button', { name: 'Retry' })
    expect(screen.getByRole('alert')).toBeInTheDocument()
    await userEvent.click(retry)
    expect(await screen.findByTestId('ok')).toHaveTextContent('Recovered')
    expect(calls).toBe(2)
  })

  it('shows an error with Retry on a network error (no response)', async () => {
    api.defaults.adapter = async () => {
      throw new Error('Network Error')
    }
    render(<Probe />)
    expect(await screen.findByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })

  it('shows a permission message without Retry on 403', async () => {
    respondWith(() => ({ status: 403 }))
    render(<Probe />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/permission/i)
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument()
  })

  it('on 401 clears the stored session and redirects to /login', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok')
    localStorage.setItem(USER_KEY, '{"role":"student"}')
    window.history.pushState({}, '', '/student/dashboard')
    const assign = vi.fn()
    vi.stubGlobal('location', { ...originalLocation, pathname: '/student/dashboard', assign })
    respondWith(() => ({ status: 401 }))

    render(<Probe />)

    await waitFor(() => expect(assign).toHaveBeenCalledWith('/login'))
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
    expect(localStorage.getItem(USER_KEY)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument()
  })
})
