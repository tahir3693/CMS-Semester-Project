import { OVERDUE_DAYS } from '../../config/toneThresholds'

const DAY_MS = 24 * 60 * 60 * 1000

/** True when the timestamp is strictly more than `days` days before `now`. Invalid dates are never overdue. */
export function isOlderThan(timestamp, days, now = Date.now()) {
  const t = new Date(timestamp).getTime()
  if (!Number.isFinite(t)) return false
  return now - t > days * DAY_MS
}

/** Complaints that are still open or in progress past the threshold. */
export function isComplaintOverdue(complaint, now = Date.now()) {
  const active = complaint?.status === 'open' || complaint?.status === 'in_progress'
  return active && isOlderThan(complaint.created_at, OVERDUE_DAYS.complaint, now)
}

/** Applications that are still pending past the threshold. */
export function isApplicationOverdue(application, now = Date.now()) {
  return application?.status === 'pending' && isOlderThan(application.submitted_at, OVERDUE_DAYS.application, now)
}
