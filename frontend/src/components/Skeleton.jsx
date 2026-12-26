const BASE = 'animate-pulse motion-reduce:animate-none rounded-lg bg-neutral-200'

export function SkeletonBlock({ className = 'h-4 w-full' }) {
  return <div aria-hidden="true" className={`${BASE} ${className}`} />
}

export function SkeletonCards({ count = 4 }) {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
    >
      {Array.from({ length: count }, (_, i) => (
        <SkeletonBlock key={i} className="h-24 w-full" />
      ))}
    </div>
  )
}

export function SkeletonTable({ rows = 5 }) {
  return (
    <div aria-hidden="true" className="space-y-2">
      <SkeletonBlock className="h-10 w-full" />
      {Array.from({ length: rows }, (_, i) => (
        <SkeletonBlock key={i} className="h-8 w-full" />
      ))}
    </div>
  )
}

export function SkeletonList({ items = 4 }) {
  return (
    <div aria-hidden="true" className="space-y-3">
      {Array.from({ length: items }, (_, i) => (
        <SkeletonBlock key={i} className="h-16 w-full" />
      ))}
    </div>
  )
}

export function SkeletonForm({ fields = 4 }) {
  return (
    <div aria-hidden="true" className="space-y-4">
      {Array.from({ length: fields }, (_, i) => (
        <div key={i} className="space-y-2">
          <SkeletonBlock className="h-4 w-1/4" />
          <SkeletonBlock className="h-10 w-full" />
        </div>
      ))}
      <SkeletonBlock className="h-10 w-32" />
    </div>
  )
}
