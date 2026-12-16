import { useEffect, useState } from 'react'
import CourseSelect from '../../components/CourseSelect'
import DashboardCard from '../../components/DashboardCard'
import ResourceState from '../../components/ResourceState'
import api from '../../services/api'

const TITLE_MAX = 200
const BODY_MAX = 5000

function errorDetail(err) {
  const detail = err.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((d) => d.msg).filter(Boolean).join('; ') || 'Request failed.'
  return 'Could not post the announcement. Please try again.'
}

export default function Announcements() {
  const [courseId, setCourseId] = useState('')
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [tick, setTick] = useState(0)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [posting, setPosting] = useState(false)
  const [postError, setPostError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    setItems([])
    setError(null)
    if (!courseId) return undefined
    let cancelled = false
    setLoading(true)
    api
      .get(`/courses/${courseId}/announcements`)
      .then((res) => {
        if (!cancelled) setItems(res.data ?? [])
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
  }, [courseId, tick])

  function handleCourseChange(id) {
    setCourseId(id)
    setSuccess('')
    setPostError('')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const errs = {}
    const t = title.trim()
    const b = body.trim()
    if (!t) errs.title = 'Title is required.'
    else if (t.length > TITLE_MAX) errs.title = `Title must be at most ${TITLE_MAX} characters.`
    if (!b) errs.body = 'Body is required.'
    else if (b.length > BODY_MAX) errs.body = `Body must be at most ${BODY_MAX} characters.`
    setFieldErrors(errs)
    setPostError('')
    setSuccess('')
    if (Object.keys(errs).length > 0) return

    setPosting(true)
    try {
      await api.post(`/courses/${courseId}/announcements`, { title: t, body: b })
      setSuccess('Announcement posted successfully.')
      setTitle('')
      setBody('')
      setTick((n) => n + 1)
    } catch (err) {
      // Keep the entered values so the user can retry.
      setPostError(errorDetail(err))
    } finally {
      setPosting(false)
    }
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-900">Announcements</h2>
      <DashboardCard>
        <CourseSelect value={courseId} onChange={handleCourseChange} />
      </DashboardCard>

      {courseId && (
        <>
          <DashboardCard title="New announcement">
            <form onSubmit={handleSubmit} noValidate className="space-y-3">
              <label className="block text-sm text-gray-700">
                Title
                <input
                  type="text"
                  className="mt-1 block w-full rounded border px-2 py-1"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
                {fieldErrors.title && <span className="text-sm text-red-700">{fieldErrors.title}</span>}
              </label>
              <label className="block text-sm text-gray-700">
                Body
                <textarea
                  rows={4}
                  className="mt-1 block w-full rounded border px-2 py-1"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
                {fieldErrors.body && <span className="text-sm text-red-700">{fieldErrors.body}</span>}
              </label>
              {postError && (
                <p role="alert" className="rounded border border-red-300 bg-red-50 p-2 text-sm text-red-800">
                  {postError}
                </p>
              )}
              {success && (
                <p role="status" className="rounded border border-green-300 bg-green-50 p-2 text-sm text-green-800">
                  {success}
                </p>
              )}
              <button
                type="submit"
                disabled={posting}
                className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {posting ? 'Posting...' : 'Post announcement'}
              </button>
            </form>
          </DashboardCard>

          <DashboardCard title="Posted announcements">
            <ResourceState loading={loading} error={error} onRetry={() => setTick((n) => n + 1)}>
              {items.length === 0 ? (
                <p className="text-sm text-gray-600">No announcements for this course yet.</p>
              ) : (
                <ul className="space-y-3">
                  {items.map((a) => (
                    <li key={a.id} className="rounded border p-3">
                      <h3 className="font-medium text-gray-900">{a.title}</h3>
                      <p className="text-xs text-gray-500">{new Date(a.created_at).toLocaleString()}</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700">{a.body}</p>
                    </li>
                  ))}
                </ul>
              )}
            </ResourceState>
          </DashboardCard>
        </>
      )}
    </div>
  )
}
