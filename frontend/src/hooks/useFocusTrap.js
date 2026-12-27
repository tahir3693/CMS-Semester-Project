import { useEffect, useRef } from 'react'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function getFocusable(container) {
  if (!container) return []
  return Array.from(container.querySelectorAll(FOCUSABLE))
}

/**
 * While `active`: moves focus into the container, wraps Tab and Shift+Tab inside it,
 * calls `onEscape` on Escape, locks body scroll, and returns focus when deactivated.
 * Focus returns to `returnFocusRef.current` if given, otherwise to the element that was
 * focused when the trap activated.
 */
export function useFocusTrap(containerRef, active, onEscape, { returnFocusRef } = {}) {
  const wasActive = useRef(false)
  const previouslyFocused = useRef(null)
  const onEscapeRef = useRef(onEscape)
  onEscapeRef.current = onEscape

  // Escape closes; Tab and Shift+Tab wrap inside the container.
  useEffect(() => {
    if (!active) return undefined
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        onEscapeRef.current?.()
        return
      }
      if (event.key !== 'Tab') return
      const container = containerRef.current
      const items = getFocusable(container)
      if (items.length === 0) {
        event.preventDefault()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      const current = document.activeElement
      const inside = container?.contains(current)
      if (event.shiftKey && (!inside || current === first)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (!inside || current === last)) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [active, containerRef])

  // Scroll lock with cleanup on deactivate and unmount.
  useEffect(() => {
    if (!active) return undefined
    document.body.classList.add('overflow-hidden')
    return () => document.body.classList.remove('overflow-hidden')
  }, [active])

  // Focus in on activate; focus back on deactivate.
  useEffect(() => {
    if (active) {
      previouslyFocused.current = document.activeElement
      const items = getFocusable(containerRef.current)
      if (items.length > 0) items[0].focus()
      else containerRef.current?.focus?.()
      wasActive.current = true
    } else if (wasActive.current) {
      wasActive.current = false
      const target = returnFocusRef?.current ?? previouslyFocused.current
      target?.focus?.()
    }
  }, [active, containerRef, returnFocusRef])
}

export default useFocusTrap
