import { NavLink } from 'react-router-dom'

/**
 * Data-driven sidebar. `items` is [{label, path}]. NavLink gives client-side
 * navigation and the active-route class. `onNavigate` lets a parent close a
 * mobile drawer after a link is selected. `variant` is 'static' (desktop
 * column) or 'drawer' (fixed-width panel inside the mobile drawer).
 */
export default function Sidebar({ title, items = [], onNavigate, variant = 'static', id }) {
  const widthClass = variant === 'drawer' ? 'h-full w-64 overflow-y-auto' : 'w-64 shrink-0'

  return (
    <aside
      id={id}
      className={`${widthClass} border-r border-neutral-200 bg-white p-4`}
      aria-label="Sidebar"
    >
      {title && (
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-600">{title}</p>
      )}
      <nav aria-label="Portal navigation">
        <ul className="space-y-1 text-sm">
          {items.map((item) => (
            <li key={item.path}>
              <NavLink
                to={item.path}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `flex min-h-10 items-center rounded-lg px-3 py-2 transition-colors ` +
                  `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 ` +
                  (isActive
                    ? 'bg-primary-50 text-primary-700 font-semibold'
                    : 'text-neutral-700 hover:bg-neutral-100')
                }
              >
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  )
}
