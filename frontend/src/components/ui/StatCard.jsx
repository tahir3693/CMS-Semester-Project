import Card from './Card'

export default function StatCard({ label, value, secondaryText, icon: Icon, trend }) {
  return (
    <Card as="div">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-neutral-600">{label}</p>
        {Icon && (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700 dark:bg-primary-900 dark:text-primary-100">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
        )}
      </div>
      <p className="mt-1 text-2xl font-semibold text-neutral-900">{value}</p>
      {trend && <p className="mt-1 text-xs font-medium text-neutral-600">{trend}</p>}
      {secondaryText && <p className="mt-1 text-xs text-neutral-600">{secondaryText}</p>}
    </Card>
  )
}
