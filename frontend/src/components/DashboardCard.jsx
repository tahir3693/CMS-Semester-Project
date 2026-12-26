import Card from './ui/Card'

export default function DashboardCard({ title, description, children }) {
  return (
    <Card>
      {title && <h3 className="text-lg font-semibold text-neutral-900">{title}</h3>}
      {description && <p className="mt-1 text-sm text-neutral-600">{description}</p>}
      {children && <div className="mt-3">{children}</div>}
    </Card>
  )
}
