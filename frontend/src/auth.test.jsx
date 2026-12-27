import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, renderHook, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import PortalShell from './components/PortalShell'
import api, { TOKEN_KEY, USER_KEY } from './services/api'
import { AuthProvider, useAuth } from './context/AuthContext'
import App from './App'

function seedSession(role) {
  localStorage.setItem(TOKEN_KEY, 'tok')
  localStorage.setItem(USER_KEY, JSON.stringify({ email: 'x@example.test', role }))
}

function renderAt(path) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </AuthProvider>,
  )
}

beforeEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('AuthContext.login', () => {
  const wrapper = ({ children }) => <AuthProvider>{children}</AuthProvider>

  it('stores token and role on success', async () => {
    vi.spyOn(api, 'post').mockResolvedValue({ data: { access_token: 'abc', role: 'student' } })
    const { result } = renderHook(() => useAuth(), { wrapper })
    await act(async () => {
      await result.current.login('s@example.test', 'pw')
    })
    expect(result.current.token).toBe('abc')
    expect(result.current.role).toBe('student')
    expect(localStorage.getItem(TOKEN_KEY)).toBe('abc')
  })

  it('surfaces the backend error message', async () => {
    vi.spyOn(api, 'post').mockRejectedValue({
      response: { status: 401, data: { detail: 'Invalid email or password' } },
    })
    const { result } = renderHook(() => useAuth(), { wrapper })
    await expect(result.current.login('s@example.test', 'bad')).rejects.toThrow(
      'Invalid email or password',
    )
    expect(result.current.token).toBeNull()
  })
})

describe('API client', () => {
  it('attaches the Authorization header', async () => {
    localStorage.setItem(TOKEN_KEY, 'my-token')
    let seen
    await api
      .get('/ping', {
        adapter: async (config) => {
          seen = config.headers.Authorization
          return { data: {}, status: 200, statusText: 'OK', headers: {}, config }
        },
      })
    expect(seen).toBe('Bearer my-token')
  })
})

describe('ProtectedRoute and routing', () => {
  it('redirects to login when there is no token', () => {
    renderAt('/student')
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('redirects a disallowed role to its own dashboard', () => {
    seedSession('faculty')
    renderAt('/student')
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
  })

  it('shows the student dashboard to a student', () => {
    seedSession('student')
    renderAt('/student')
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.getByTestId('navbar-role')).toHaveTextContent('Student')
  })

  it.each([
    ['student', '/faculty', '/student/dashboard'],
    ['faculty', '/hostel', '/faculty/dashboard'],
    ['hostel_admin', '/student', '/hostel/dashboard'],
  ])('sends %s visiting %s to %s', (role, visit, expected) => {
    seedSession(role)
    function Where() {
      return <div data-testid="where">{useLocation().pathname}</div>
    }
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={[visit]}>
          <Where />
          <App />
        </MemoryRouter>
      </AuthProvider>,
    )
    expect(screen.getByTestId('where').textContent).toMatch(new RegExp(`^${expected}$|^${expected.replace('/dashboard', '')}$`))
  })

  it('shows the no-portal message to system_admin', () => {
    seedSession('system_admin')
    renderAt('/student')
    expect(screen.getByText('No portal available for this role.')).toBeInTheDocument()
  })
})

describe('PortalShell sidebar toggle', () => {
  it('opens and closes the sidebar', async () => {
    seedSession('student')
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/x']}>
          <Routes>
            <Route element={<PortalShell />}>
              <Route path="/x" element={<div>content</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    )
    const sidebar = document.getElementById('portal-sidebar')
    expect(sidebar.className).toMatch(/(^| )invisible( |$)/)
    const toggle = screen.getByRole('button', { name: 'Menu' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    await userEvent.click(toggle)
    expect(sidebar.className).not.toMatch(/(^| )invisible( |$)/)
    expect(screen.getByRole('button', { name: 'Close menu' })).toHaveAttribute('aria-expanded', 'true')

    await userEvent.click(screen.getByRole('button', { name: 'Close menu' }))
    expect(sidebar.className).toMatch(/(^| )invisible( |$)/)
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false')
  })
})
