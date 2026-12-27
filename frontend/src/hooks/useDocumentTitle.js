import { useEffect } from 'react'
import { formatDocumentTitle } from '../utils/documentTitle'

export default function useDocumentTitle(title) {
  useEffect(() => {
    document.title = formatDocumentTitle(title)
  }, [title])
}

export { useDocumentTitle }