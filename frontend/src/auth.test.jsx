import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, renderHook, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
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
    expect(screen.getByText('University CMS Login')).toBeInTheDocument()
  })

  it('redirects a disallowed role to its own dashboard', () => {
    seedSession('faculty')
    renderAt('/student')
    expect(screen.getByText('Faculty Dashboard')).toBeInTheDocument()
  })

  it('shows the student dashboard to a student', () => {
    seedSession('student')
    renderAt('/student')
    expect(screen.getByText('Student Dashboard')).toBeInTheDocument()
    expect(screen.getByTestId('navbar-role')).toHaveTextContent('Student')
  })

  it('shows the no-portal message to system_admin', () => {
    seedSession('system_admin')
    renderAt('/student')
    expect(screen.getByText('No portal available for this role.')).toBeInTheDocument()
  })
})
