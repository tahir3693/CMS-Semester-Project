import EmptyState from './EmptyState'
import { getErrorMessage } from '../utils/errorMessage'

const RETRY_KINDS = new Set(['network', 'server', 'unknown'])

/**
 * Renders loading, error or empty state, otherwise `children`.
 * - 401: renders nothing (the Axios interceptor clears the session and redirects).
 * - network, server, unknown errors: message plus a Retry button.
 * - 403 and 404/422: message only.
 * - `empty` (with no error): EmptyState using `emptyTitle` as the item name
 *   ("No {emptyTitle} yet.") and `emptyHint`.
 */
export default function ResourceState({
  loading,
  error,
  onRetry,
  empty = false,
  emptyTitle = 'items',
  emptyHint,
  children = null,
}) {
  if (loading) {
    return (
      <div role="status" className="flex items-center gap-2 p-6 text-slate-600">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600" />
        Loading...
      </div>
    )
  }

  if (error) {
    const { kind, message } = getErrorMessage(error)
    if (kind === 'unauthorized') return null

    if (kind === 'forbidden') {
      return (
        <div role="alert" className="rounded border border-amber-300 bg-amber-50 p-4 text-amber-800">
          {message}
        </div>
      )
    }

    return (
      <div role="alert" className="rounded border border-red-300 bg-red-50 p-4 text-red-800">
        <p>{message}</p>
        {RETRY_KINDS.has(kind) && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-2 rounded bg-red-600 px-3 py-1 text-white hover:bg-red-700"
          >
            Retry
          </button>
        )}
      </div>
    )
  }

  if (empty) {
    return <EmptyState itemName={emptyTitle} hint={emptyHint} />
  }

  return children
}
