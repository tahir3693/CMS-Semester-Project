import { AlertTriangle, ShieldAlert } from 'lucide-react'
import EmptyState from './EmptyState'
import Button from './ui/Button'
import { SkeletonCards, SkeletonForm, SkeletonList, SkeletonTable } from './Skeleton'
import { getErrorMessage } from '../utils/errorMessage'

const RETRY_KINDS = new Set(['network', 'server', 'unknown'])

function renderSkeleton(variant) {
  switch (variant) {
    case 'cards':
      return <SkeletonCards />
    case 'table':
      return <SkeletonTable />
    case 'form':
      return <SkeletonForm />
    case 'cards-table':
      return (
        <div className="space-y-6">
          <SkeletonCards />
          <SkeletonTable />
        </div>
      )
    case 'list':
    default:
      return <SkeletonList />
  }
}

/**
 * Renders loading, error or empty state, otherwise `children`.
 * - 401: renders nothing (the Axios interceptor clears the session and redirects).
 * - network, server, unknown errors: message plus a Retry button.
 * - 403 and 404/422: message only.
 * - `empty` (with no error): EmptyState using `emptyTitle` as the item name
 *   ("No {emptyTitle} yet.") and `emptyHint`, with optional `emptyIcon` and `emptyAction`.
 * - `skeleton`: loading layout, one of 'cards' | 'table' | 'list' | 'form' | 'cards-table'.
 */
export default function ResourceState({
  loading,
  error,
  onRetry,
  empty = false,
  emptyTitle = 'items',
  emptyHint,
  skeleton = 'list',
  emptyIcon,
  emptyAction,
  children = null,
}) {
  if (loading) {
    return (
      <div role="status" aria-busy="true">
        {renderSkeleton(skeleton)}
        <span className="sr-only">Loading...</span>
      </div>
    )
  }

  if (error) {
    const { kind, message } = getErrorMessage(error)
    if (kind === 'unauthorized') return null

    if (kind === 'forbidden') {
      return (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-warning-600 bg-warning-100 p-4 text-warning-800"
        >
          <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
          <p className="text-sm">{message}</p>
        </div>
      )
    }

    return (
      <div
        role="alert"
        className="flex items-start gap-3 rounded-xl border border-danger-600 bg-danger-100 p-4 text-danger-800"
      >
        <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
        <div>
          <p className="text-sm">{message}</p>
          {RETRY_KINDS.has(kind) && (
            <Button variant="danger" size="sm" className="mt-3" onClick={onRetry}>
              Retry
            </Button>
          )}
        </div>
      </div>
    )
  }

  if (empty) {
    return (
      <EmptyState itemName={emptyTitle} hint={emptyHint} icon={emptyIcon} action={emptyAction} />
    )
  }

  return children
}
