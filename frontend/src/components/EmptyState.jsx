export default function EmptyState({ itemName, hint }) {
  return (
    <div className="py-6 text-center">
      <p className="text-sm text-gray-500">No {itemName} yet.</p>
      {hint && <p className="mt-1 text-xs text-gray-400">{hint}</p>}
    </div>
  )
}
