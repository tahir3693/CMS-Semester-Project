import { sidebarItemsFor } from '../config/sidebarItems'

export const PORTAL_NAMES = {
  student: 'Student Portal',
  faculty: 'Faculty Portal',
  hostel_admin: 'Hostel Portal',
}

/** Returns the sidebar label of the item matching the path (exact, then longest prefix). */
export function pageTitleFor(role, pathname) {
  const items = sidebarItemsFor(role)
  const path = String(pathname ?? '').replace(/\/+$/, '')
  const exact = items.find((item) => item.path === path)
  if (exact) return exact.label
  const prefix = items
    .filter((item) => path.startsWith(`${item.path}/`))
    .sort((a, b) => b.path.length - a.path.length)[0]
  return prefix ? prefix.label : (PORTAL_NAMES[role] ?? 'University CMS')
}