import useDocumentTitle from '../../hooks/useDocumentTitle'

export default function PageHeader({ title, description, actions }) {
  useDocumentTitle(typeof title === 'string' ? title : '')
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{title}</h1>
        {description && <p className="mt-1 text-base text-neutral-600">{description}</p>}
      </div>
      {actions}
    </header>
  )
}
