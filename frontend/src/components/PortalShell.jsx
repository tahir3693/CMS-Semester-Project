import { Outlet, useLocation } from 'react-router-dom'
import AssistantWidget from './AssistantWidget'
import Navbar from './Navbar'
import Sidebar from './Sidebar'
import { useAuth } from '../context/AuthContext'
import useDrawer from '../hooks/useDrawer'
import useSidebarCollapsed from '../hooks/useSidebarCollapsed'
import useMediaQuery from '../hooks/useMediaQuery'
import { PORTAL_TITLES, sidebarItemsFor } from '../config/sidebarItems'

/**
 * Shared portal layout. Sidebar items come from the per-role config.
 * From 1024px (lg:) the sidebar sits beside the content and can be collapsed
 * to icons; below that it is an off-canvas drawer opened from the top bar menu
 * button. Page content is rendered through <Outlet />.
 */
export default function PortalShell() {
  const { role } = useAuth()
  const { open, toggle, close, drawerRef, menuButtonRef } = useDrawer()
  const { collapsed, toggleCollapsed } = useSidebarCollapsed()
  const isDesktop = useMediaQuery('(min-width: 1024px)', false)
  const items = sidebarItemsFor(role)
  const title = PORTAL_TITLES[role]
  const { pathname } = useLocation()
  const showAssistant =
    (role === 'student' || role === 'faculty') && !pathname.replace(/\/+$/, '').endsWith('/assistant')

  return (
    <div className="flex min-h-screen flex-col bg-neutral-50 text-neutral-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-primary-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:outline-none focus:ring-2 focus:ring-primary-600 focus:ring-offset-2 dark:focus:ring-offset-neutral-50"
      >
        Skip to main content
      </a>
      <Navbar onMenuClick={toggle} menuOpen={open} menuControlsId="portal-sidebar" menuButtonRef={menuButtonRef} />
      <div className="flex flex-1">
        {open && (
          <div
            className="fixed inset-0 z-30 bg-scrim/50 lg:hidden"
            onClick={close}
            aria-hidden="true"
          />
        )}
        <div
          id="portal-sidebar"
          ref={drawerRef}
          className={`fixed inset-y-0 left-0 z-40 w-64 transition-drawer duration-200 motion-reduce:transition-none lg:static lg:z-auto lg:flex lg:w-auto lg:translate-x-0 lg:visible ${
            open ? 'translate-x-0 visible' : '-translate-x-full invisible'
          }`}
        >
          <Sidebar
            title={title}
            items={items}
            onNavigate={close}
            variant={isDesktop ? 'static' : 'drawer'}
            collapsed={collapsed}
            onToggleCollapse={toggleCollapsed}
            showCollapse
          />
        </div>
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 p-4 focus:outline-none sm:p-6">
          <Outlet />
        </main>
      </div>
      {showAssistant && <AssistantWidget role={role} />}
    </div>
  )
}
