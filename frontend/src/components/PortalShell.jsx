import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import Navbar from './Navbar'
import Sidebar from './Sidebar'
import { useAuth } from '../context/AuthContext'
import { PORTAL_TITLES, sidebarItemsFor } from '../config/sidebarItems'

/**
 * Shared portal layout. Sidebar items come from the per-role config.
 * From 768px (md:) the sidebar sits beside the content; below that it is
 * hidden behind a toggle. Page content is rendered through <Outlet />.
 */
export default function PortalShell() {
  const { role } = useAuth()
  const [open, setOpen] = useState(false)
  const items = sidebarItemsFor(role)
  const title = PORTAL_TITLES[role]

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <div className="border-b bg-gray-50 px-4 py-2 md:hidden">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="portal-sidebar"
          className="rounded border px-3 py-1 text-sm text-gray-700"
        >
          {open ? 'Close menu' : 'Menu'}
        </button>
      </div>
      <div className="flex flex-1 flex-col md:flex-row">
        <div id="portal-sidebar" className={`${open ? 'block' : 'hidden'} md:block`}>
          <Sidebar title={title} items={items} onNavigate={() => setOpen(false)} />
        </div>
        <main className="min-w-0 flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
