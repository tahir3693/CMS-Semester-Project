import { useId } from 'react'

const BASE =
  'block w-full min-h-10 rounded-lg border border-neutral-300 bg-surface px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-500 ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-50 ' +
  'disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-600'

export default function Input({ id, label, error, hint, ariaLabel, trailing, className = '', ...rest }) {
  const generatedId = useId()
  const fieldId = id ?? generatedId
  const hintId = hint ? `${fieldId}-hint` : null
  const errorId = error ? `${fieldId}-error` : null
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined
  const stateClass = error ? 'border-danger-600' : ''

  return (
    <div className="space-y-1">
      {label && (
        <label htmlFor={fieldId} className="block text-sm font-medium text-neutral-700">
          {label}
        </label>
      )}
      {trailing ? (
        <div className="relative">
          <input
            {...rest}
            id={fieldId}
            aria-label={ariaLabel}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={describedBy}
            className={`${BASE} ${stateClass} pr-12 ${className}`.replace(/\s+/g, ' ').trim()}
          />
          <div className="absolute inset-y-0 right-0 flex items-center pr-1">{trailing}</div>
        </div>
      ) : (
        <input
          {...rest}
          id={fieldId}
          aria-label={ariaLabel}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          className={`${BASE} ${stateClass} ${className}`.replace(/\s+/g, ' ').trim()}
        />
      )}
      {hint && (
        <p id={hintId} className="text-sm text-neutral-600">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-sm text-danger-700 dark:text-danger-100">
          {error}
        </p>
      )}
    </div>
  )
}
