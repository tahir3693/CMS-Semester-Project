import { Outlet } from 'react-router-dom'
import Navbar from './Navbar'
import Sidebar from './Sidebar'
import { useAuth } from '../context/AuthContext'
import useDrawer from '../hooks/useDrawer'
import { PORTAL_TITLES, sidebarItemsFor } from '../config/sidebarItems'

/**
 * Shared portal layout. Sidebar items come from the per-role config.
 * From 1024px (lg:) the sidebar sits beside the content; below that it is an
 * off-canvas drawer opened from the Navbar menu button. Page content is
 * rendered through <Outlet />.
 */
export default function PortalShell() {
  const { role } = useAuth()
  const { open, toggle, close, drawerRef, menuButtonRef } = useDrawer()
  const items = sidebarItemsFor(role)
  const title = PORTAL_TITLES[role]

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar onMenuClick={toggle} menuOpen={open} menuControlsId="portal-sidebar" menuButtonRef={menuButtonRef} />
      <div className="flex flex-1">
        {open && (
          <div
            className="fixed inset-0 z-30 bg-neutral-900/50 lg:hidden"
            onClick={close}
            aria-hidden="true"
          />
        )}
        <div
          id="portal-sidebar"
          ref={drawerRef}
          className={`fixed inset-y-0 left-0 z-40 w-64 transition-drawer duration-200 motion-reduce:transition-none lg:static lg:z-auto lg:translate-x-0 lg:visible ${
            open ? 'translate-x-0 visible' : '-translate-x-full invisible'
          }`}
        >
          <Sidebar title={title} items={items} onNavigate={close} variant="drawer" />
        </div>
        <main className="min-w-0 flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
