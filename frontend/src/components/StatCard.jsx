export default function StatCard({ label, value, secondaryText }) {
  return (
    <div className="rounded-lg border bg-white p-4 shadow-sm">
      <p className="text-sm text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-gray-900">{value}</p>
      {secondaryText && <p className="mt-1 text-xs text-gray-500">{secondaryText}</p>}
    </div>
  )
}
