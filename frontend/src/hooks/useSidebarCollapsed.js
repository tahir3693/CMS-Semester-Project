import { useCallback, useState } from 'react'
import { readBoolean, writeBoolean } from '../utils/safeStorage'

export const SIDEBAR_COLLAPSED_KEY = 'cms-sidebar-collapsed'

/** Collapsed state of the desktop sidebar, persisted in localStorage. */
export default function useSidebarCollapsed() {
  const [collapsed, setCollapsed] = useState(() => readBoolean(SIDEBAR_COLLAPSED_KEY))

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev
      writeBoolean(SIDEBAR_COLLAPSED_KEY, next)
      return next
    })
  }, [])

  return { collapsed, toggleCollapsed }
}

export { useSidebarCollapsed }
