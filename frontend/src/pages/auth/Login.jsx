import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { dashboardPathFor, useAuth } from '../../context/AuthContext'
import Input from '../../components/ui/Input'
import SubmitButton from '../../components/SubmitButton'

export default function Login() {
  const { login, token, role } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (token && role) return <Navigate to={dashboardPathFor(role)} replace />

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const userRole = await login(email, password)
      navigate(dashboardPathFor(userRole), { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-neutral-50 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-4 rounded-xl border border-neutral-200 bg-white p-6 shadow-card"
      >
        <h1>University CMS Login</h1>
        <Input
          id="email"
          label="Email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Input
          id="password"
          label="Password"
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && (
          <p role="alert" className="text-sm text-danger-700">
            {error}
          </p>
        )}
        <SubmitButton pending={submitting} pendingLabel="Signing in..." className="w-full">
          Sign in
        </SubmitButton>
      </form>
    </main>
  )
}