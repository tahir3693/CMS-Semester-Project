const BASE_CLASSES =
  'rounded-xl border border-neutral-200 bg-surface shadow-card p-4 sm:p-6'

export default function Card({
  as: Component = 'section',
  title,
  actions,
  className = '',
  children,
}) {
  const classes = className ? `${BASE_CLASSES} ${className}` : BASE_CLASSES
  const hasHeader = Boolean(title) || Boolean(actions)

  return (
    <Component className={classes}>
      {hasHeader && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {title ? <h2 className="text-lg font-semibold">{title}</h2> : <span />}
          {actions}
        </div>
      )}
      {children}
    </Component>
  )
}
