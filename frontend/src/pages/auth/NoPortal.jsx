import Navbar from '../../components/Navbar'

export default function NoPortal() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="p-6">
        <p>No portal available for this role.</p>
      </main>
    </div>
  )
}
