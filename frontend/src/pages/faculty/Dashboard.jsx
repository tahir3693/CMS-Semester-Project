import PortalShell from '../../components/PortalShell'

export default function Dashboard() {
  return (
    <PortalShell
      portal="Faculty"
      sidebarItems={['Dashboard', 'Courses', 'Attendance', 'Marks', 'Announcements', 'Insights', 'Assistant']}
      cards={['My Courses', 'Attendance', 'Marks', 'Insights']}
    />
  )
}
