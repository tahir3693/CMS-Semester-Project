import { Inbox } from 'lucide-react'
import Button from './Button'

export default function EmptyState({ itemName, hint, icon: Icon = Inbox, action, message }) {
  return (
    <div className="flex flex-col items-center py-8 text-center">
      <Icon className="h-10 w-10 text-neutral-400" aria-hidden="true" />
      <p className="mt-3 text-sm text-neutral-600">{message ?? `No ${itemName} yet.`}</p>
      {hint && <p className="mt-1 text-xs text-neutral-500">{hint}</p>}
      {action && (
        <Button variant="secondary" size="sm" className="mt-4" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  )
}
