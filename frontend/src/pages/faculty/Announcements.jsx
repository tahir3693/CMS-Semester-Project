import { useEffect, useState } from 'react'
import CourseSelect from '../../components/CourseSelect'
import DashboardCard from '../../components/DashboardCard'
import PageHeader from '../../components/PageHeader'
import ResourceState from '../../components/ResourceState'
import SubmitButton from '../../components/SubmitButton'
import Input from '../../components/ui/Input'
import Textarea from '../../components/ui/Textarea'
import { useToast } from '../../components/ui/Toast'
import api from '../../services/api'
import { getErrorMessage } from '../../utils/errorMessage'
import { formatDateTime } from '../../utils/formatNumber'

const TITLE_MAX = 200
const BODY_MAX = 5000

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
  const toast = useToast()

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
    if (Object.keys(errs).length > 0) return

    setPosting(true)
    try {
      await api.post(`/courses/${courseId}/announcements`, { title: t, body: b })
      toast.success('Announcement posted successfully.')
      setTitle('')
      setBody('')
      setTick((n) => n + 1)
    } catch (err) {
      // Keep the entered values so the user can retry.
      toast.error(getErrorMessage(err).message)
    } finally {
      setPosting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Announcements" />
      <DashboardCard>
        <CourseSelect value={courseId} onChange={setCourseId} />
      </DashboardCard>
      {courseId && (
        <>
          <DashboardCard title="New announcement">
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <Input
                label="Title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                error={fieldErrors.title}
              />
              <Textarea
                label="Body"
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                error={fieldErrors.body}
              />
              <SubmitButton pending={posting} pendingLabel="Posting...">
                Post announcement
              </SubmitButton>
            </form>
          </DashboardCard>
          <DashboardCard title="Posted announcements">
            <ResourceState
              loading={loading}
              error={error}
              onRetry={() => setTick((n) => n + 1)}
              empty={!loading && !error && items.length === 0}
              emptyTitle="announcements"
              emptyHint="No announcements for this course yet."
              skeleton="list"
            >
              <ul className="space-y-3">
                {items.map((a) => (
                  <li key={a.id} className="rounded-lg border border-neutral-200 p-3">
                    <h3 className="break-words font-medium text-neutral-900">{a.title}</h3>
                    <p className="text-xs text-neutral-600">{formatDateTime(a.created_at)}</p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm text-neutral-700">{a.body}</p>
                  </li>
                ))}
              </ul>
            </ResourceState>
          </DashboardCard>
        </>
      )}
    </div>
  )
}
