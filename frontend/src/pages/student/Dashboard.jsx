import PortalShell from '../../components/PortalShell'

export default function Dashboard() {
  return (
    <PortalShell
      portal="Student"
      sidebarItems={['Dashboard', 'Profile', 'Courses', 'Timetable', 'Attendance', 'Results', 'Hostel', 'Announcements', 'Assistant']}
      cards={['Attendance', 'Courses', 'Results', 'Hostel']}
    />
  )
}
