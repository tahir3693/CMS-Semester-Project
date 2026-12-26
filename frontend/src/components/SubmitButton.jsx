import Button from './ui/Button'

export default function SubmitButton({
  pending = false,
  pendingLabel = 'Saving...',
  children,
  className = '',
  ...rest
}) {
  return (
    <Button variant="primary" type="submit" {...rest} loading={pending} className={className}>
      {pending ? pendingLabel : children}
    </Button>
  )
}
