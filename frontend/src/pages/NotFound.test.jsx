import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import App from '../App'
import { AuthProvider } from '../context/AuthContext'
import { TOKEN_KEY, USER_KEY } from '../services/api'

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>
}

function renderAt(path) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Where />
        <App />
      </MemoryRouter>
    </AuthProvider>,
  )
}

function seed(role) {
  localStorage.setItem(TOKEN_KEY, 'tok')
  localStorage.setItem(USER_KEY, JSON.stringify({ email: 'x@example.test', role }))
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('404 page', () => {
  it('renders for an unmatched path without redirecting', () => {
    renderAt('/no/such/page')
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent('/no/such/page')
    expect(document.title).toBe('Page not found | University CMS')
  })

  it('links anonymous visitors to /login', () => {
    renderAt('/missing')
    expect(screen.getByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/login')
  })

  it.each([
    ['student', '/student'],
    ['faculty', '/faculty'],
    ['hostel_admin', '/hostel'],
  ])('links a %s to %s', (role, home) => {
    seed(role)
    renderAt('/missing')
    expect(screen.getByRole('link', { name: /back to dashboard/i })).toHaveAttribute('href', home)
  })

  it('keeps / redirecting to /login when anonymous', () => {
    renderAt('/')
    expect(screen.getByTestId('where')).toHaveTextContent('/login')
    expect(screen.queryByText('Page not found')).not.toBeInTheDocument()
  })

  it('keeps / redirecting to the portal home when signed in', () => {
    seed('student')
    renderAt('/')
    expect(screen.getByTestId('where').textContent).toMatch(/^\/student/)
    expect(screen.queryByText('Page not found')).not.toBeInTheDocument()
  })

  it('still redirects unknown paths inside a portal prefix to its dashboard', () => {
    seed('faculty')
    renderAt('/faculty/nothing-here')
    expect(screen.getByTestId('where')).toHaveTextContent('/faculty/dashboard')
    expect(screen.queryByText('Page not found')).not.toBeInTheDocument()
  })
})
