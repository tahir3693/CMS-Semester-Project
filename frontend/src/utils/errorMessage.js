export const NETWORK_MESSAGE = 'Cannot reach the server. Check your connection and try again.'
export const UNAUTHORIZED_MESSAGE = 'Your session has expired. Please sign in again.'
export const FORBIDDEN_MESSAGE = 'You do not have permission to view this.'
export const CLIENT_FALLBACK_MESSAGE =
  'We could not process that request. Please check your input.'
export const SERVER_MESSAGE = 'Something went wrong on our side. Please try again.'
export const UNKNOWN_MESSAGE = 'Something went wrong. Please try again.'

/**
 * Map an Axios error to a user-facing { kind, message }.
 * kind: 'network' | 'unauthorized' | 'forbidden' | 'client' | 'server' | 'unknown'
 * Raw server text is only shown for 404/422 when `detail` is a string.
 */
export function getErrorMessage(error) {
  const response = error?.response
  if (!response) {
    return { kind: 'network', message: NETWORK_MESSAGE }
  }

  const status = response.status
  if (status === 401) {
    return { kind: 'unauthorized', message: UNAUTHORIZED_MESSAGE }
  }
  if (status === 403) {
    return { kind: 'forbidden', message: FORBIDDEN_MESSAGE }
  }
  if (status === 404 || status === 422) {
    const detail = response.data?.detail
    if (typeof detail === 'string' && detail.trim() !== '') {
      return { kind: 'client', message: detail }
    }
    return { kind: 'client', message: CLIENT_FALLBACK_MESSAGE }
  }
  if (typeof status === 'number' && status >= 500) {
    return { kind: 'server', message: SERVER_MESSAGE }
  }
  return { kind: 'unknown', message: UNKNOWN_MESSAGE }
}
