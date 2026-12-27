import { NavLink } from 'react-router-dom'
import { GraduationCap, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { iconForPath } from '../config/sidebarIcons'

function portalNameFrom(title) {
  if (!title) return 'Portal'
  return /portal$/i.test(title.trim()) ? title.trim() : `${title.trim()} Portal`
}

/**
 * Data-driven sidebar. `items` is [{label, path}]. NavLink gives client-side
 * navigation, the active-route class and aria-current. `onNavigate` lets a
 * parent close a mobile drawer after a link is selected. `variant` is 'static'
 * (desktop column) or 'drawer' (fixed-width panel inside the mobile drawer).
 * `collapsed` narrows the desktop column to icons only; `showCollapse` shows
 * the collapse control (desktop only) which calls `onToggleCollapse`.
 */
export default function Sidebar({
  title,
  items = [],
  onNavigate,
  variant = 'static',
  id,
  collapsed = false,
  onToggleCollapse,
  showCollapse = false,
}) {
  const isCollapsed = collapsed && variant !== 'drawer'
  const widthClass = isCollapsed
    ? 'w-16 shrink-0'
    : variant === 'drawer'
      ? 'h-full w-64 overflow-y-auto'
      : 'w-64 shrink-0'
  const portalName = portalNameFrom(title)
  const ToggleIcon = isCollapsed ? PanelLeftOpen : PanelLeftClose
  const toggleLabel = isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'

  return (
    <aside
      id={id}
      className={`${widthClass} flex flex-col border-r border-neutral-200 bg-surface p-2 transition-[width] motion-reduce:transition-none`}
      aria-label="Sidebar"
    >
      <div className={`mb-3 flex items-center gap-3 px-2 py-2 ${isCollapsed ? 'justify-center' : ''}`}>
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-600 text-white"
          aria-hidden="true"
        >
          <GraduationCap className="h-5 w-5" />
        </span>
        <p
          className={
            isCollapsed
              ? 'sr-only'
              : 'truncate text-sm font-semibold text-neutral-900'
          }
        >
          {portalName}
        </p>
      </div>
      <nav aria-label="Portal navigation" className="flex-1">
        <ul className="space-y-1 text-sm">
          {items.map((item) => {
            const Icon = iconForPath(item.path)
            return (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  onClick={onNavigate}
                  title={isCollapsed ? item.label : undefined}
                  aria-label={isCollapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    `flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 transition-colors ` +
                    `${isCollapsed ? 'justify-center' : ''} ` +
                    `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-50 ` +
                    (isActive
                      ? 'bg-primary-50 text-primary-700 font-semibold dark:bg-primary-900 dark:text-primary-100'
                      : 'text-neutral-700 hover:bg-neutral-100')
                  }
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </NavLink>
              </li>
            )
          })}
        </ul>
      </nav>
      {showCollapse && (
        <div className="mt-3 hidden border-t border-neutral-200 pt-2 lg:block">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={toggleLabel}
            aria-expanded={!isCollapsed}
            title={toggleLabel}
            className={
              'flex min-h-10 w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-neutral-700 transition-colors hover:bg-neutral-100 ' +
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-50 ' +
              (isCollapsed ? 'justify-center' : '')
            }
          >
            <ToggleIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
            {!isCollapsed && <span>Collapse</span>}
          </button>
        </div>
      )}
    </aside>
  )
}
