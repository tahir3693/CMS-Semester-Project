import { Link } from 'react-router-dom'
import Card from './ui/Card'

const LINK_CLASSES =
  'flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-surface px-4 py-2 text-sm font-medium text-neutral-700 ' +
  'transition-colors hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 ' +
  'focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-50'

const GRID_BY_COUNT = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 sm:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
}

function gridFor(count) {
  if (GRID_BY_COUNT[count]) return GRID_BY_COUNT[count]
  return count % 3 === 0 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'
}

/** Shortcut links to existing routes. `actions` is [{ label, path, icon }]. */
export default function QuickActions({ actions, title = 'Quick actions' }) {
  if (!Array.isArray(actions) || actions.length === 0) return null
  return (
    <Card>
      <h2 className="text-lg font-semibold text-neutral-900">{title}</h2>
      <ul className={`mt-3 grid gap-3 ${gridFor(actions.length)}`}>
        {actions.map(({ label, path, icon: Icon }) => (
          <li key={path} className="min-w-0">
            <Link to={path} className={LINK_CLASSES}>
              {Icon && <Icon className="h-4 w-4" aria-hidden="true" />}
              <span className="min-w-0 truncate">{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}

