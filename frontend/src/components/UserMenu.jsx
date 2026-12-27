import { useEffect, useRef, useState } from 'react'
import { LogOut } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { displayNameFromEmail, initialsFromName } from '../utils/identity'
import Badge from './ui/Badge'

const ROLE_LABELS = {
  student: 'Student',
  faculty: 'Faculty',
  hostel_admin: 'Hostel Admin',
  system_admin: 'System Admin',
}

/** Avatar button that opens a menu with identity details and Logout. */
export default function UserMenu() {
  const { role, user, logout } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const buttonRef = useRef(null)

  const name = displayNameFromEmail(user?.email)
  const initials = initialsFromName(name)
  const roleLabel = ROLE_LABELS[role] ?? role

  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    const onPointerDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onPointerDown)
    }
  }, [open])

  const handleLogout = () => {
    setOpen(false)
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`User menu: ${name}`}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-10 items-center gap-2 rounded-lg p-1 text-sm text-neutral-700 transition-colors hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-50"
      >
        <span
          aria-hidden="true"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-600 text-xs font-semibold text-white"
        >
          {initials}
        </span>
        <span className="hidden font-medium text-neutral-900 sm:inline">{name}</span>
        <Badge tone="primary" data-testid="navbar-role" className="hidden sm:inline-flex">
          {roleLabel}
        </Badge>
      </button>
      {open && (
        <div
          role="menu"
          aria-label="User menu"
          className="absolute right-0 z-30 mt-2 w-64 rounded-xl border border-neutral-200 bg-surface p-2 shadow-lg"
        >
          <div className="px-3 py-2">
            <p className="text-sm font-semibold text-neutral-900">{name}</p>
            {user?.email && <p className="truncate text-xs text-neutral-600">{user.email}</p>}
            <Badge tone="primary" className="mt-2">
              {roleLabel}
            </Badge>
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={handleLogout}
            className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-neutral-700 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Logout
          </button>
        </div>
      )}
    </div>
  )
}
