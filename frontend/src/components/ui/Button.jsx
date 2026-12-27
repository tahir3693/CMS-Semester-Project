import { Loader2 } from 'lucide-react'

const BASE_CLASSES =
  'inline-flex min-h-10 min-w-10 items-center justify-center gap-2 rounded-lg font-medium transition-colors ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-50 ' +
  'disabled:cursor-not-allowed disabled:opacity-60'

const VARIANT_CLASSES = {
  primary: 'bg-primary-600 text-white hover:bg-primary-700',
  secondary: 'bg-surface text-neutral-700 border border-neutral-300 hover:bg-neutral-50',
  danger: 'bg-danger-600 text-white hover:bg-danger-700',
  ghost: 'text-neutral-700 hover:bg-neutral-100',
}

const SIZE_CLASSES = {
  md: 'px-4 py-2 text-sm',
  sm: 'px-3 py-1.5 text-sm',
}

export default function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  loading = false,
  leftIcon: LeftIcon,
  disabled = false,
  className = '',
  children,
  ...rest
}) {
  const classes = [
    BASE_CLASSES,
    VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
    SIZE_CLASSES[size] || SIZE_CLASSES.md,
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button
      {...rest}
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading ? 'true' : undefined}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        LeftIcon && <LeftIcon className="h-4 w-4" aria-hidden="true" />
      )}
      {children}
    </button>
  )
}
