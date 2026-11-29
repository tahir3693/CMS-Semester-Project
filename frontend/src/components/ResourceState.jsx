/**
 * Renders loading, 403, or 5xx/network error state. Renders `children` when
 * there is nothing to show (not loading, no error). A 401 is handled by the
 * Axios interceptor (session cleared, redirect to /login).
 */
export default function ResourceState({ loading, error, onRetry, children = null }) {
  if (loading) {
    return (
      <div role="status" className="flex items-center gap-2 p-6 text-slate-600">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600" />
        Loading...
      </div>
    )
  }

  if (error) {
    const status = error.response?.status
    if (status === 403) {
      return (
        <div role="alert" className="rounded border border-amber-300 bg-amber-50 p-4 text-amber-800">
          You do not have permission to view this.
        </div>
      )
    }
    if (status === 401) return null
    return (
      <div role="alert" className="rounded border border-red-300 bg-red-50 p-4 text-red-800">
        <p>Something went wrong. Please try again.</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 rounded bg-red-600 px-3 py-1 text-white hover:bg-red-700"
        >
          Retry
        </button>
      </div>
    )
  }

  return children
}
