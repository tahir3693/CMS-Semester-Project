import { useCallback, useEffect, useReducer, useRef } from 'react'
import { drawerReducer, initialDrawerState } from './drawerReducer'
import { useFocusTrap } from './useFocusTrap'

const DESKTOP_QUERY = '(min-width: 1024px)'

export function useDrawer() {
  const [state, dispatch] = useReducer(drawerReducer, initialDrawerState)
  const { open } = state
  const menuButtonRef = useRef(null)
  const drawerRef = useRef(null)

  const toggle = useCallback(() => dispatch('TOGGLE'), [])
  const close = useCallback(() => dispatch('CLOSE'), [])
  const onEscape = useCallback(() => dispatch('ESCAPE'), [])

  // Focus in, Tab wrap, Escape, scroll lock and focus return to the menu button.
  useFocusTrap(drawerRef, open, onEscape, { returnFocusRef: menuButtonRef })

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

  return { open, toggle, close, menuButtonRef, drawerRef }
}

export default useDrawer
