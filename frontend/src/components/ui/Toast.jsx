import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { CheckCircle2, Info, XCircle, X } from 'lucide-react'
import IconButton from './IconButton'
import { toastReducer, TOAST_DURATION_MS } from './toastReducer'

const noop = () => {}
const FALLBACK = { notify: noop, success: noop, error: noop, info: noop, dismiss: noop }
const ToastContext = createContext(null)

const TYPE_STYLES = {
  success: { icon: CheckCircle2, iconClass: 'text-success-600' },
  error: { icon: XCircle, iconClass: 'text-danger-600' },
  info: { icon: Info, iconClass: 'text-primary-600' },
}

function ToastItem({ toast, onDismiss }) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const paused = hovered || focused
  const style = TYPE_STYLES[toast.type] || TYPE_STYLES.info
  const Icon = style.icon

  useEffect(() => {
    if (paused) return undefined
    const timer = setTimeout(() => onDismiss(toast.id), TOAST_DURATION_MS)
    return () => clearTimeout(timer)
  }, [paused, toast.id, onDismiss])

  return (
    <div
      role={toast.type === 'error' ? 'alert' : 'status'}
      data-toast-type={toast.type}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
      }}
      className={`pointer-events-auto flex w-full items-start gap-3 rounded-xl border border-neutral-200 bg-surface p-3 shadow-lg motion-safe:animate-toast-in`}
    >
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${style.iconClass}`} aria-hidden="true" />
      <p className="min-w-0 flex-1 break-words py-2 text-sm text-neutral-900">{toast.message}</p>
      <IconButton icon={X} label="Dismiss notification" onClick={() => onDismiss(toast.id)} />
    </div>
  )
}

export function ToastRegion({ toasts, onDismiss }) {
  return (
    <div className="pointer-events-none fixed right-4 top-4 z-50 flex w-full max-w-sm flex-col gap-2">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  )
}

export function ToastProvider({ children }) {
  const [toasts, dispatch] = useReducer(toastReducer, [])
  const counter = useRef(0)

  const dismiss = useCallback((id) => dispatch({ type: 'DISMISS', id }), [])
  const notify = useCallback((type, message) => {
    counter.current += 1
    const id = `toast-${counter.current}`
    dispatch({ type: 'ADD', toast: { id, type, message } })
    return id
  }, [])

  const value = useMemo(
    () => ({
      notify,
      dismiss,
      success: (message) => notify('success', message),
      error: (message) => notify('error', message),
      info: (message) => notify('info', message),
    }),
    [notify, dismiss],
  )

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastRegion toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext) || FALLBACK
}

export default ToastProvider
