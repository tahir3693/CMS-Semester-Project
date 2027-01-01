import { useCallback, useEffect, useRef, useState } from 'react'

const MODIFIER_KEYS = ['metaKey', 'ctrlKey', 'shiftKey', 'altKey']

/**
 * Warns before unsaved work is lost.
 * - Closing or reloading the tab: the browser's own leave prompt (beforeunload).
 * - Clicking an in-app link: the click is held and `pending` becomes non-null.
 * - `guard(action)`: runs `action` now, or holds it while `dirty` is true.
 * Call `discard()` to continue with the held link or action, or `keepEditing()` to drop it.
 * The browser Back button cannot be held without a data router, so only the
 * tab-close prompt covers it.
 */
export default function useUnsavedChangesGuard(dirty) {
  const [pending, setPending] = useState(null)
  const bypass = useRef(false)
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty

  useEffect(() => {
    if (!dirty) return undefined
    const onBeforeUnload = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  useEffect(() => {
    if (!dirty) return undefined
    const onClick = (event) => {
      if (bypass.current || event.defaultPrevented || event.button !== 0) return
      if (MODIFIER_KEYS.some((key) => event[key])) return
      const link = event.target?.closest?.('a[href]')
      if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return
      const url = new URL(link.href, window.location.href)
      if (url.origin !== window.location.origin) return
      if (url.pathname === window.location.pathname && url.search === window.location.search) return
      event.preventDefault()
      event.stopPropagation()
      setPending({ type: 'link', link })
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [dirty])

  const guard = useCallback((action) => {
    if (dirtyRef.current) setPending({ type: 'action', action })
    else action()
  }, [])

  const keepEditing = useCallback(() => setPending(null), [])

  const discard = useCallback(() => {
    const held = pending
    setPending(null)
    if (!held) return
    if (held.type === 'action') {
      held.action()
    } else {
      bypass.current = true
      try {
        held.link.click()
      } finally {
        bypass.current = false
      }
    }
  }, [pending])

  return { guard, pending, keepEditing, discard }
}
