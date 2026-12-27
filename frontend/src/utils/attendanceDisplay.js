import { ATTENDANCE_THRESHOLDS } from '../config/toneThresholds'

/**
 * Display-only estimate of how many more classes can be missed while keeping
 * attendance (present / total) at or above the minimum. Returns null without data.
 */
export function classesCanMiss(present, total, minPercent = ATTENDANCE_THRESHOLDS.danger) {
  const p = Number(present)
  const t = Number(total)
  if (!Number.isFinite(p) || !Number.isFinite(t) || t <= 0 || p < 0) return null
  const m = Math.floor((p * 100) / minPercent - t + 1e-9)
  return Math.max(0, m)
}

export function totalsFromCourses(courses) {
  const list = Array.isArray(courses) ? courses : []
  return list.reduce(
    (acc, c) => ({
      present: acc.present + (Number(c.present_count) || 0),
      total: acc.total + (Number(c.total_classes) || 0),
    }),
    { present: 0, total: 0 },
  )
}
