export const MAX_TOASTS = 4
export const TOAST_DURATION_MS = 5000

// state: Toast[] ordered oldest -> newest, Toast = { id, type, message }
export function toastReducer(state, action) {
  switch (action?.type) {
    case 'ADD':
      return [...state, action.toast].slice(-MAX_TOASTS)
    case 'DISMISS':
      return state.some((toast) => toast.id === action.id)
        ? state.filter((toast) => toast.id !== action.id)
        : state
    default:
      return state
  }
}
