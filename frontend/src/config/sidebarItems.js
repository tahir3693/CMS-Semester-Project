/** Per-role sidebar entries (Requirement 14.2-14.4). */
export const SIDEBAR_ITEMS = {
  student: [
    { label: 'Dashboard', path: '/student/dashboard' },
    { label: 'Profile', path: '/student/profile' },
    { label: 'Courses', path: '/student/courses' },
    { label: 'Timetable', path: '/student/timetable' },
    { label: 'Attendance', path: '/student/attendance' },
    { label: 'Results', path: '/student/results' },
    { label: 'Announcements', path: '/student/announcements' },
    { label: 'Hostel', path: '/student/hostel' },
    { label: 'Complaints', path: '/student/complaints' },
    { label: 'Assistant', path: '/student/assistant' },
  ],
  faculty: [
    { label: 'Dashboard', path: '/faculty/dashboard' },
    { label: 'Courses', path: '/faculty/courses' },
    { label: 'Mark Attendance', path: '/faculty/attendance' },
    { label: 'Marks', path: '/faculty/marks' },
    { label: 'Announcements', path: '/faculty/announcements' },
    { label: 'Timetable', path: '/faculty/timetable' },
    { label: 'Insights', path: '/faculty/insights' },
    { label: 'Assistant', path: '/faculty/assistant' },
  ],
  hostel_admin: [
    { label: 'Dashboard', path: '/hostel/dashboard' },
    { label: 'Applications', path: '/hostel/applications' },
    { label: 'Rooms', path: '/hostel/rooms' },
    { label: 'Allocation', path: '/hostel/allocation' },
    { label: 'Complaints', path: '/hostel/complaints' },
    { label: 'Announcements', path: '/hostel/announcements' },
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


