import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { occupancyByBuilding, occupancyPercent } from '../../utils/dashboardData'
import { OCCUPANCY_THRESHOLDS, OVERDUE_DAYS } from '../../config/toneThresholds'
import { getTone } from '../../utils/getTone'
import { isApplicationOverdue, isComplaintOverdue } from './overdue'
import OccupancyMeter from './OccupancyMeter'

const DAY = 24 * 60 * 60 * 1000
const NOW = Date.UTC(2024, 5, 30)

describe('occupancy thresholds', () => {
  it.each([
    [8499, 'success', 'Normal'],
    [8500, 'warning', 'High'],
    [9499, 'warning', 'High'],
    [9500, 'danger', 'Full'],
  ])('%i of 10000 beds is %s', (occupied, tone, label) => {
    const percent = occupancyPercent(occupied, 10000)
    expect(getTone('occupancy', percent)).toBe(tone)
    render(<OccupancyMeter name="Block A" occupied={occupied} total={10000} percent={percent} />)
    expect(screen.getByText(new RegExp(`\\u00b7 ${label}$`))).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Block A occupancy' })).toBeInTheDocument()
  })

  it('truncates so 84.99 is not displayed as 85', () => {
    expect(occupancyPercent(8499, 10000)).toBe(84.9)
    expect(occupancyPercent(9499, 10000)).toBe(94.9)
    expect(OCCUPANCY_THRESHOLDS).toEqual({ danger: 95, warning: 85 })
  })

  it('returns null without beds', () => {
    expect(occupancyPercent(0, 0)).toBeNull()
    expect(occupancyByBuilding([{ building: 'A', beds: [] }])).toEqual([])
    expect(occupancyByBuilding(null)).toEqual([])
  })

  it('groups beds by building', () => {
    const rooms = [
      { building: 'B', beds: [{ status: 'occupied' }, { status: 'unavailable' }] },
      { building: 'A', beds: [{ status: 'occupied' }] },
      { building: 'B', beds: [{ status: 'available' }, { status: 'occupied' }] },
    ]
    expect(occupancyByBuilding(rooms)).toEqual([
      { building: 'A', occupied: 1, total: 1, percent: 100 },
      { building: 'B', occupied: 2, total: 4, percent: 50 },
    ])
  })
})

describe('bed status tones', () => {
  it('maps bed statuses to tones', () => {
    expect(getTone('status', 'available')).toBe('success')
    expect(getTone('status', 'occupied')).toBe('warning')
    expect(getTone('status', 'unavailable')).toBe('danger')
  })
})

describe('overdue rules', () => {
  const old = new Date(NOW - (OVERDUE_DAYS.complaint + 1) * DAY).toISOString()
  const fresh = new Date(NOW - DAY).toISOString()

  it('flags unresolved complaints older than the threshold', () => {
    expect(isComplaintOverdue({ status: 'open', created_at: old }, NOW)).toBe(true)
    expect(isComplaintOverdue({ status: 'in_progress', created_at: old }, NOW)).toBe(true)
    expect(isComplaintOverdue({ status: 'resolved', created_at: old }, NOW)).toBe(false)
    expect(isComplaintOverdue({ status: 'open', created_at: fresh }, NOW)).toBe(false)
    expect(isComplaintOverdue({ status: 'open', created_at: 'bad' }, NOW)).toBe(false)
  })

  it('flags only pending applications older than the threshold', () => {
    expect(isApplicationOverdue({ status: 'pending', submitted_at: old }, NOW)).toBe(true)
    expect(isApplicationOverdue({ status: 'approved', submitted_at: old }, NOW)).toBe(false)
    expect(isApplicationOverdue({ status: 'pending', submitted_at: fresh }, NOW)).toBe(false)
  })
})

