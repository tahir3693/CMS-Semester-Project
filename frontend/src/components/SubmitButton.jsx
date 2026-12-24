export default function SubmitButton({
  pending = false,
  pendingLabel = 'Saving...',
  children,
  className = '',
  ...rest
}) {
  return (
    <button
      type="submit"
      {...rest}
      disabled={pending || rest.disabled}
      className={`rounded bg-slate-800 px-3 py-2 text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60 ${className}`.trim()}
    >
      {pending ? pendingLabel : children}
    </button>
  )
}
