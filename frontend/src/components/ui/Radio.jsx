import { useId } from 'react'

const BASE =
  'h-4 w-4 shrink-0 ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-50 ' +
  'disabled:cursor-not-allowed'

/** className should set an accent-* color; it defaults to the primary accent. */
export default function Radio({ id, label, className = 'accent-primary-600', labelClassName = 'text-neutral-700', ...rest }) {
  const generatedId = useId()
  const fieldId = id ?? generatedId

  return (
    <div className="inline-flex min-h-10 items-center gap-2">
      <input {...rest} type="radio" id={fieldId} className={`${BASE} ${className}`.trim()} />
      {label && (
        <label htmlFor={fieldId} className={`text-sm capitalize ${labelClassName}`}>
          {label}
        </label>
      )}
    </div>
  )
}
