import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Building2, Eye, EyeOff, GraduationCap, Home, Users } from 'lucide-react'
import { dashboardPathFor, useAuth } from '../../context/AuthContext'
import Input from '../../components/ui/Input'
import IconButton from '../../components/ui/IconButton'
import SubmitButton from '../../components/SubmitButton'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import { validateLogin } from '../../utils/validateLogin'
import { loginErrorMessage } from '../../utils/loginError'

const PORTALS = [
  { icon: GraduationCap, name: 'Student Portal', text: 'Courses, attendance, results and hostel requests.' },
  { icon: Users, name: 'Faculty Portal', text: 'Mark attendance, upload marks and review student performance.' },
  { icon: Home, name: 'Hostel Portal', text: 'Review applications, manage rooms and resolve complaints.' },
]

function Logo({ className = '' }) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-600 text-white">
        <GraduationCap className="h-6 w-6" aria-hidden="true" />
      </span>
      <span className="text-lg font-semibold">University CMS</span>
    </div>
  )
}

export default function Login() {
  useDocumentTitle('Sign in')
  const { login, token, role } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (token && role) return <Navigate to={dashboardPathFor(role)} replace />

  const handleEmail = (e) => {
    const value = e.target.value
    setEmail(value)
    if (fieldErrors.email) {
      const { email: next } = validateLogin({ email: value, password: 'x' })
      setFieldErrors((prev) => ({ ...prev, email: next }))
    }
  }

  const handlePassword = (e) => {
    const value = e.target.value
    setPassword(value)
    if (fieldErrors.password && value) setFieldErrors((prev) => ({ ...prev, password: undefined }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submitting) return
    setError('')
    const errors = validateLogin({ email, password })
    setFieldErrors(errors)
    if (errors.email || errors.password) return
    setSubmitting(true)
    try {
      const userRole = await login(email, password)
      navigate(dashboardPathFor(userRole), { replace: true })
    } catch (err) {
      setError(loginErrorMessage(err.message))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="grid min-h-screen bg-neutral-50 text-neutral-900 lg:grid-cols-2">
      <aside
        className="hidden flex-col justify-between bg-primary-700 p-12 text-white lg:flex"
        data-testid="brand-panel"
      >
        <Logo />
        <div className="space-y-8">
          <div className="space-y-3">
            <p className="text-3xl font-semibold">One campus, three portals.</p>
            <p className="text-primary-100">
              University CMS brings students, faculty and hostel staff into a single workspace.
            </p>
          </div>
          <ul className="space-y-4">
            {PORTALS.map(({ icon: Icon, name, text }) => (
              <li key={name} className="flex items-start gap-3">
                <Icon className="mt-1 h-5 w-5 shrink-0" aria-hidden="true" />
                <span>
                  <span className="block font-medium">{name}</span>
                  <span className="block text-sm text-primary-100">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="flex items-center gap-2 text-sm text-primary-100">
          <Building2 className="h-4 w-4" aria-hidden="true" />
          International Islamic University Islamabad
        </p>
      </aside>

      <main className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-6">
          <Logo className="lg:hidden" />
          <div className="space-y-1">
            <h1>Sign in</h1>
            <p className="text-sm text-neutral-600">Enter your university account details to continue.</p>
          </div>
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <Input
              id="email"
              label="Email"
              type="email"
              autoComplete="email"
              value={email}
              error={fieldErrors.email}
              onChange={handleEmail}
            />
            <Input
              id="password"
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              error={fieldErrors.password}
              onChange={handlePassword}
              trailing={
                <IconButton
                  icon={showPassword ? EyeOff : Eye}
                  label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((v) => !v)}
                />
              }
            />
            {error && (
              <p role="alert" className="text-sm text-danger-700 dark:text-danger-100">
                {error}
              </p>
            )}
            <SubmitButton
              pending={submitting}
              disabled={submitting}
              pendingLabel="Signing in..."
              className="w-full"
            >
              Sign in
            </SubmitButton>
          </form>
        </div>
      </main>
    </div>
  )
}
