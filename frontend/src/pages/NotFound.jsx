import { Link } from 'react-router-dom'
import { dashboardPathFor, useAuth } from '../context/AuthContext'
import useDocumentTitle from '../hooks/useDocumentTitle'

const LINK_CLASSES =
  'inline-flex min-h-10 min-w-10 items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-700 ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-50'

export default function NotFound() {
  const { token, role } = useAuth()
  useDocumentTitle('Page not found')
  const signedIn = Boolean(token && role)
  const to = signedIn ? dashboardPathFor(role) : '/login'

  return (
    <main className="flex min-h-screen items-center justify-center bg-neutral-50 p-4 sm:p-6">
      <div className="w-full max-w-md rounded-xl border border-neutral-200 bg-surface p-6 text-center shadow-sm sm:p-8">
        <p className="text-sm font-semibold text-primary-700">404</p>
        <h1 className="mt-2">Page not found</h1>
        <p className="mt-2 text-base text-neutral-700">
          The page you are looking for does not exist or has been moved.
        </p>
        <Link to={to} className={`${LINK_CLASSES} mt-6`}>
          {signedIn ? 'Back to dashboard' : 'Go to sign in'}
        </Link>
      </div>
    </main>
  )
}
