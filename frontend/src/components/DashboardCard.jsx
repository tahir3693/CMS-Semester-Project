export default function DashboardCard({ title, description, children }) {
  return (
    <section className="rounded-lg border bg-white p-4 shadow-sm">
      {title && <h3 className="font-medium text-gray-900">{title}</h3>}
      {description && <p className="mt-1 text-sm text-gray-500">{description}</p>}
      {children && <div className="mt-3">{children}</div>}
    </section>
  )
}
