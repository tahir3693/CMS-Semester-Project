import { forwardRef } from 'react'

const BASE_CLASSES =
  'inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg p-2 transition-colors ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-50 ' +
  'disabled:cursor-not-allowed disabled:opacity-60'

const VARIANT_CLASSES = {
  ghost: 'text-neutral-700 hover:bg-neutral-100',
  secondary: 'bg-surface text-neutral-700 border border-neutral-300 hover:bg-neutral-50',
}

const IconButton = forwardRef(function IconButton(
  { icon: Icon, label, variant = 'ghost', type = 'button', className = '', ...rest },
  ref,
) {
  if (import.meta.env?.DEV && (typeof label !== 'string' || label.trim() === '')) {
    console.error('IconButton requires a non-empty "label" prop for its accessible name.')
  }

  const classes = [BASE_CLASSES, VARIANT_CLASSES[variant] || VARIANT_CLASSES.ghost, className]
    .filter(Boolean)
    .join(' ')

  return (
    <button {...rest} ref={ref} type={type} className={classes} aria-label={label}>
      {Icon && <Icon className="h-5 w-5" aria-hidden="true" />}
    </button>
  )
})

export default IconButton
