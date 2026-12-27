import { useEffect, useState } from 'react'

function supported() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
}

export default function useMediaQuery(query, fallback = false) {
  const [matches, setMatches] = useState(() => (supported() ? window.matchMedia(query).matches : fallback))

  useEffect(() => {
    if (!supported()) {
      setMatches(fallback)
      return undefined
    }
    const list = window.matchMedia(query)
    const onChange = (event) => setMatches(event.matches)
    setMatches(list.matches)
    if (typeof list.addEventListener === 'function') {
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    }
    if (typeof list.addListener === 'function') {
      list.addListener(onChange)
      return () => list.removeListener(onChange)
    }
    return undefined
  }, [query, fallback])

  return matches
}

export { useMediaQuery }
