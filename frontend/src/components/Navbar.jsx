import { Menu, X } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { pageTitleFor } from '../utils/pageTitle'
import IconButton from './ui/IconButton'
import ThemeToggle from './ThemeToggle'
import UserMenu from './UserMenu'

/**
 * Top bar. Renders no h1 (each page owns its Page_Title). The menu button is
 * shown only when `onMenuClick` is provided and only below the lg breakpoint.
 */
export default function Navbar({ onMenuClick, menuOpen = false, menuControlsId, menuButtonRef }) {
  const { role } = useAuth()
  const { pathname } = useLocation()

  return (
    <header className="flex items-center justify-between border-b border-neutral-200 bg-surface px-4 py-2 sm:px-6">
      <div className="flex min-w-0 items-center gap-2">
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
        <p className="truncate text-lg font-semibold text-neutral-900">{pageTitleFor(role, pathname)}</p>
      </div>
      <div className="flex items-center gap-2">
        <ThemeToggle />
        <UserMenu />
      </div>
    </header>
  )
}
