import Card from './ui/Card'

export default function StatCard({ label, value, secondaryText }) {
  return (
    <Card as="div">
      <p className="text-sm text-neutral-600">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-neutral-900">{value}</p>
      {secondaryText && <p className="mt-1 text-xs text-neutral-600">{secondaryText}</p>}
    </Card>
  )
}
