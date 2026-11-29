export default function Sidebar({ title, items = [] }) {
  return (
    <aside className="w-56 shrink-0 border-r bg-gray-50 p-4">
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</h2>
      <ul className="space-y-1 text-sm">
        {items.map((item) => (
          <li key={item} className="rounded px-2 py-1 text-gray-700">
            {item}
          </li>
        ))}
      </ul>
    </aside>
  )
}
