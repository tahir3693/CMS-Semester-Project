import useDocumentTitle from '../../hooks/useDocumentTitle'
import { normalizeText } from '../../utils/tableDisplay'

export default function PageHeader({ title, description, actions }) {
  useDocumentTitle(typeof title === 'string' ? title : '')
  // A description that only repeats the title (ignoring case and punctuation) adds nothing.
  const duplicate =
    typeof title === 'string' &&
    typeof description === 'string' &&
    normalizeText(title) === normalizeText(description)
  const showDescription = Boolean(description) && !duplicate
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="break-words text-2xl font-semibold text-neutral-900">{title}</h1>
        {showDescription && <p className="mt-1 text-base text-neutral-600">{description}</p>}
      </div>
      {actions}
    </header>
  )
}
