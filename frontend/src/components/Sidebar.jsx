import { NavLink } from 'react-router-dom'

/**
 * Data-driven sidebar. `items` is [{label, path}]. NavLink gives client-side
 * navigation and the active-route class. `onNavigate` lets a parent close a
 * mobile drawer after a link is selected.
 */
export default function Sidebar({ title, items = [], onNavigate }) {
  return (
    <aside className="w-56 shrink-0 border-r bg-gray-50 p-4" aria-label="Sidebar">
      {title && (
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</h2>
      )}
      <nav>
        <ul className="space-y-1 text-sm">
          {items.map((item) => (
            <li key={item.path}>
              <NavLink
                to={item.path}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `block rounded px-2 py-1 ${
                    isActive
                      ? 'bg-indigo-100 font-semibold text-indigo-700'
                      : 'text-gray-700 hover:bg-gray-100'
                  }`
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
