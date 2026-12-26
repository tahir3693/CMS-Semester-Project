import { useCallback, useEffect, useReducer, useRef } from 'react'
import { drawerReducer, initialDrawerState } from './drawerReducer'

const DESKTOP_QUERY = '(min-width: 1024px)'
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function getFocusable(container) {
  if (!container) return []
  return Array.from(container.querySelectorAll(FOCUSABLE))
}

export function useDrawer() {
  const [state, dispatch] = useReducer(drawerReducer, initialDrawerState)
  const { open } = state
  const menuButtonRef = useRef(null)
  const drawerRef = useRef(null)
  const wasOpen = useRef(false)

  const toggle = useCallback(() => dispatch('TOGGLE'), [])
  const close = useCallback(() => dispatch('CLOSE'), [])

  // Escape closes; Tab and Shift+Tab wrap inside the drawer while open.
  useEffect(() => {
    if (!open) return undefined
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        dispatch('ESCAPE')
        return
      }
      if (event.key !== 'Tab') return
      const items = getFocusable(drawerRef.current)
      if (items.length === 0) {
        event.preventDefault()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      const inside = drawerRef.current?.contains(active)
      if (event.shiftKey && (!inside || active === first)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (!inside || active === last)) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open])

  // Close when the viewport grows to the desktop breakpoint.
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined
    }
    const mql = window.matchMedia(DESKTOP_QUERY)
    if (!mql) return undefined
    function onChange(event) {
      if (event.matches) dispatch('RESIZE_DESKTOP')
    }
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange)
      return () => mql.removeEventListener('change', onChange)
    }
    if (typeof mql.addListener === 'function') {
      mql.addListener(onChange)
      return () => mql.removeListener(onChange)
    }
    return undefined
  }, [])

  // Scroll lock with cleanup on close and unmount.
  useEffect(() => {
    if (!open) return undefined
    document.body.classList.add('overflow-hidden')
    return () => document.body.classList.remove('overflow-hidden')
  }, [open])

  // Focus into the drawer on open; back to the menu button on close.
  useEffect(() => {
    if (open) {
      const items = getFocusable(drawerRef.current)
      if (items.length > 0) items[0].focus()
      wasOpen.current = true
    } else if (wasOpen.current) {
      wasOpen.current = false
      menuButtonRef.current?.focus()
    }
  }, [open])

  return { open, toggle, close, menuButtonRef, drawerRef }
}

export default useDrawer
