import Navbar from '../../components/Navbar'
import Card from '../../components/ui/Card'
import useDocumentTitle from '../../hooks/useDocumentTitle'

export default function NoPortal() {
  useDocumentTitle('No portal available')
  return (
    <div className="min-h-screen bg-neutral-50">
      <Navbar />
      <main className="p-4 sm:p-6">
        <Card>
          <h1>No portal available</h1>
          <p className="mt-2 text-base text-neutral-700">No portal available for this role.</p>
        </Card>
      </main>
    </div>
  )
}
