import { Menu, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import IconButton from './ui/IconButton'
import Button from './ui/Button'

const ROLE_LABELS = {
  student: 'Student',
  faculty: 'Faculty',
  hostel_admin: 'Hostel Admin',
  system_admin: 'System Admin',
}

/**
 * Top bar. Renders no h1 (each page owns its Page_Title). The menu button is
 * shown only when `onMenuClick` is provided and only below the lg breakpoint.
 */
export default function Navbar({ onMenuClick, menuOpen = false, menuControlsId, menuButtonRef }) {
  const { role, user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <header className="flex items-center justify-between border-b border-neutral-200 bg-white px-4 py-2 sm:px-6">
      <div className="flex items-center gap-2">
        {onMenuClick && (
          <IconButton
            ref={menuButtonRef}
            icon={menuOpen ? X : Menu}
            label={menuOpen ? 'Close menu' : 'Menu'}
            onClick={onMenuClick}
            aria-expanded={menuOpen}
            aria-controls={menuControlsId}
            className="lg:hidden"
          />
        )}
        <p className="text-lg font-semibold text-primary-700">University CMS</p>
      </div>
      <div className="flex items-center gap-3 text-sm text-neutral-700">
        <span
          data-testid="navbar-role"
          className="rounded-full bg-primary-50 px-3 py-1 font-medium text-primary-700"
        >
          {ROLE_LABELS[role] ?? role}
        </span>
        {user?.email && <span className="hidden text-neutral-600 sm:inline">{user.email}</span>}
        <Button type="button" variant="secondary" size="sm" onClick={handleLogout}>
          Logout
        </Button>
      </div>
    </header>
  )
}
