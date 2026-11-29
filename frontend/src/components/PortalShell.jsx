import Navbar from './Navbar'
import Sidebar from './Sidebar'
import DashboardCard from './DashboardCard'

/** Shared dashboard layout used by the three portal dashboard shells. */
export default function PortalShell({ portal, sidebarItems, cards }) {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <div className="flex flex-1">
        <Sidebar title={portal} items={sidebarItems} />
        <main className="flex-1 p-6">
          <h2 className="mb-4 text-xl font-semibold">{portal} Dashboard</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((c) => (
              <DashboardCard key={c} title={c} description="Coming soon." />
            ))}
          </div>
        </main>
      </div>
    </div>
  )
}
