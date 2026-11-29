/** Per-role sidebar entries (Requirement 14.2-14.4). */
export const SIDEBAR_ITEMS = {
  student: [
    { label: 'Dashboard', path: '/student/dashboard' },
    { label: 'Attendance', path: '/student/attendance' },
  ],
  faculty: [
    { label: 'Dashboard', path: '/faculty/dashboard' },
    { label: 'Mark Attendance', path: '/faculty/attendance' },
  ],
  hostel_admin: [
    { label: 'Dashboard', path: '/hostel/dashboard' },
    { label: 'Applications', path: '/hostel/applications' },
  ],
}

export const PORTAL_TITLES = {
  student: 'Student',
  faculty: 'Faculty',
  hostel_admin: 'Hostel',
}

export function sidebarItemsFor(role) {
  return SIDEBAR_ITEMS[role] ?? []
}
