export function recentAnnouncements(list, limit = 5) {
  return Array.isArray(list) ? list.slice(0, limit) : []
}

/**
 * Series of finite course percentages in original order, or null when fewer
 * than two are available.
 */
export function percentageTrend(courses) {
  if (!Array.isArray(courses)) return null
  const series = courses
    .filter((c) => c != null && c.percentage != null && c.percentage !== '' && Number.isFinite(Number(c.percentage)))
    .map((c) => {
      const value = Number(c.percentage)
      return { label: c.course_code ?? c.label ?? '', value, percentage: value }
    })
  return series.length >= 2 ? series : null
}

/** Counts beds by status across rooms; null when there are no beds. */
export function bedOccupancy(rooms) {
  if (!Array.isArray(rooms)) return null
  const counts = { occupied: 0, available: 0, unavailable: 0, total: 0 }
  for (const room of rooms) {
    for (const bed of room?.beds ?? []) {
      if (bed.status in counts && bed.status !== 'total') counts[bed.status] += 1
      else continue
      counts.total += 1
    }
  }
  return counts.total > 0 ? counts : null
}
/**
 * Occupied share of all beds as a percentage truncated to one decimal, so a value just
 * below a threshold (84.99, 94.99) is never displayed as the threshold itself.
 * Null when the total is not a positive number.
 */
export function occupancyPercent(occupied, total) {
  const o = Number(occupied)
  const t = Number(total)
  if (!Number.isFinite(o) || !Number.isFinite(t) || t <= 0) return null
  return Math.floor(Math.min(100, Math.max(0, (o / t) * 100)) * 10) / 10
}

/**
 * Bed counts per building, sorted by building name, as
 * [{ building, occupied, total, percent }]. Empty array when there are no beds.
 */
export function occupancyByBuilding(rooms) {
  if (!Array.isArray(rooms)) return []
  const byBuilding = new Map()
  for (const room of rooms) {
    const beds = room?.beds ?? []
    if (beds.length === 0) continue
    const key = room.building ?? ''
    const entry = byBuilding.get(key) ?? { building: key, occupied: 0, total: 0 }
    for (const bed of beds) {
      entry.total += 1
      if (bed.status === 'occupied') entry.occupied += 1
    }
    byBuilding.set(key, entry)
  }
  return [...byBuilding.values()]
    .sort((a, b) => String(a.building).localeCompare(String(b.building)))
    .map((e) => ({ ...e, percent: occupancyPercent(e.occupied, e.total) }))
}
