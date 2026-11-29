import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const ROLE_LABELS = {
  student: 'Student',
  faculty: 'Faculty',
  hostel_admin: 'Hostel Admin',
  system_admin: 'System Admin',
}

export default function Navbar() {
  const { role, user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <header className="flex items-center justify-between bg-indigo-700 px-6 py-3 text-white">
      <h1 className="text-lg font-semibold">University CMS</h1>
      <div className="flex items-center gap-4 text-sm">
        <span data-testid="navbar-role">{ROLE_LABELS[role] ?? role}</span>
        {user?.email && <span className="hidden sm:inline opacity-80">{user.email}</span>}
        <button
          type="button"
          onClick={handleLogout}
          className="rounded bg-white/20 px-3 py-1 hover:bg-white/30"
        >
          Logout
        </button>
      </div>
    </header>
  )
}
