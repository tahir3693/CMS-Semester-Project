import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import Login from './Login'
import { AuthProvider } from '../../context/AuthContext'
import api from '../../services/api'

function renderLogin() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/student" element={<div>student home</div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
}

beforeEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})
afterEach(cleanup)

const email = () => screen.getByLabelText('Email')
const password = () => screen.getByLabelText('Password')
const submit = () => screen.getByRole('button', { name: /^sign in/i })

describe('Login page', () => {
  it('renders one h1, labelled fields and a submit button', () => {
    renderLogin()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(email()).toBeInTheDocument()
    expect(password()).toBeInTheDocument()
    expect(submit()).toBeInTheDocument()
  })

  it('shows messages with aria-invalid and sends no request when both fields are empty', async () => {
    const post = vi.spyOn(api, 'post')
    renderLogin()
    await userEvent.click(submit())
    expect(email()).toHaveAttribute('aria-invalid', 'true')
    expect(password()).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Enter your email address.')).toHaveAttribute('id', email().getAttribute('aria-describedby'))
    expect(screen.getByText('Enter your password.')).toHaveAttribute('id', password().getAttribute('aria-describedby'))
    expect(post).not.toHaveBeenCalled()
  })

  it('rejects an invalid email address without a request', async () => {
    const post = vi.spyOn(api, 'post')
    renderLogin()
    await userEvent.type(email(), 'not-an-email')
    await userEvent.type(password(), 'pw')
    await userEvent.click(submit())
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument()
    expect(email()).toHaveAttribute('aria-invalid', 'true')
    expect(password()).not.toHaveAttribute('aria-invalid')
    expect(post).not.toHaveBeenCalled()
  })

  it('clears a message once the value becomes valid', async () => {
    renderLogin()
    await userEvent.click(submit())
    await userEvent.type(email(), 'a@b.co')
    await userEvent.type(password(), 'x')
    expect(screen.queryByText('Enter your email address.')).not.toBeInTheDocument()
    expect(screen.queryByText('Enter your password.')).not.toBeInTheDocument()
    expect(email()).not.toHaveAttribute('aria-invalid')
  })

  it('toggles password visibility with aria-pressed and label', async () => {
    renderLogin()
    expect(password()).toHaveAttribute('type', 'password')
    const show = screen.getByRole('button', { name: 'Show password' })
    expect(show).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(show)
    expect(password()).toHaveAttribute('type', 'text')
    const hide = screen.getByRole('button', { name: 'Hide password' })
    expect(hide).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(hide)
    expect(password()).toHaveAttribute('type', 'password')
  })

  it('shows the pending state, keeps values, then redirects on success', async () => {
    let resolve
    const post = vi.spyOn(api, 'post').mockReturnValue(new Promise((r) => (resolve = r)))
    renderLogin()
    await userEvent.type(email(), 's@example.test')
    await userEvent.type(password(), 'pw')
    await userEvent.click(submit())
    const pending = await screen.findByRole('button', { name: /signing in/i })
    expect(pending).toBeDisabled()
    expect(pending).toHaveAttribute('aria-busy', 'true')
    expect(email()).toHaveValue('s@example.test')
    expect(password()).toHaveValue('pw')
    expect(post).toHaveBeenCalledWith('/auth/login', { email: 's@example.test', password: 'pw' })
    resolve({ data: { access_token: 't', role: 'student' } })
    expect(await screen.findByText('student home')).toBeInTheDocument()
  })

  it('shows the wrong-credentials message and keeps values', async () => {
    vi.spyOn(api, 'post').mockRejectedValue({
      response: { status: 401, data: { detail: 'Invalid email or password' } },
    })
    renderLogin()
    await userEvent.type(email(), 's@example.test')
    await userEvent.type(password(), 'bad')
    await userEvent.click(submit())
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/incorrect email or password/i)
    expect(email()).toHaveValue('s@example.test')
    expect(password()).toHaveValue('bad')
    await waitFor(() => expect(submit()).not.toBeDisabled())
  })

  it('shows a different message for a network error', async () => {
    vi.spyOn(api, 'post').mockRejectedValue(new Error('Network Error'))
    renderLogin()
    await userEvent.type(email(), 's@example.test')
    await userEvent.type(password(), 'pw')
    await userEvent.click(submit())
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/unable to reach the server/i)
    expect(alert).not.toHaveTextContent(/incorrect email or password/i)
  })
})
