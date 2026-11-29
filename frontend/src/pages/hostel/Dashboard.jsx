import PortalShell from '../../components/PortalShell'

export default function Dashboard() {
  return (
    <PortalShell
      portal="Hostel"
      sidebarItems={['Dashboard', 'Applications', 'Rooms', 'Allocation', 'Complaints']}
      cards={['Applications', 'Rooms', 'Allocation', 'Complaints']}
    />
  )
}
