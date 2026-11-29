import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../services/api'

/**
 * Fetch a resource through the shared Axios instance.
 * Returns { data, loading, error, reload }. `error` is the Axios error (or null);
 * use error.response?.status to tell 403 from 5xx/network failures.
 */
export default function useApiResource(url, config) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [tick, setTick] = useState(0)
  const configRef = useRef(config)
  configRef.current = config

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    api
      .get(url, configRef.current)
      .then((res) => {
        if (!cancelled) setData(res.data)
      })
      .catch((err) => {
        if (!cancelled) setError(err)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [url, tick])

  const reload = useCallback(() => setTick((t) => t + 1), [])

  return { data, loading, error, reload }
}
