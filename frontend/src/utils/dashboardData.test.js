import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { recentAnnouncements, percentageTrend, bedOccupancy } from './dashboardData'

describe('dashboardData properties', () => {
  // Feature: ui-polish, Property 18: Recent announcements limit
  // **Validates: Requirements 7.3**
  it('Property 18: recent announcements returns the first min(n, 5) items in order', () => {
    fc.assert(
      fc.property(fc.array(fc.record({ id: fc.integer(), title: fc.string() }), { maxLength: 30 }), (list) => {
        const result = recentAnnouncements(list)
        expect(result).toHaveLength(Math.min(list.length, 5))
        expect(result).toEqual(list.slice(0, Math.min(list.length, 5)))
      }),
      { numRuns: 100 },
    )
  })

  // Feature: ui-polish, Property 19: Percentage trend series
  // **Validates: Requirements 7.4, 7.8**
  it('Property 19: percentage trend is null below two finite values, else the finite percentages in order', () => {
    const percentageArb = fc.oneof(
      fc.double({ min: 0, max: 100, noNaN: true }),
      fc.constantFrom(null, undefined, NaN, Infinity, -Infinity),
    )
    const courseArb = fc.record({ course_code: fc.string({ minLength: 1, maxLength: 8 }), percentage: percentageArb })
    fc.assert(
      fc.property(fc.array(courseArb, { maxLength: 15 }), (courses) => {
        const expected = courses.map((c) => c.percentage).filter((p) => typeof p === 'number' && Number.isFinite(p))
        const result = percentageTrend(courses)
        if (expected.length < 2) {
          expect(result).toBeNull()
        } else {
          expect(result.map((item) => item.percentage)).toEqual(expected)
        }
      }),
      { numRuns: 100 },
    )
  })

  // Feature: ui-polish, Property 20: Bed occupancy counts
  // **Validates: Requirements 7.5, 7.8**
  it('Property 20: bed occupancy counts per status sum to the total, null without beds', () => {
    const statuses = ['available', 'occupied', 'unavailable']
    const roomArb = fc.record({
      beds: fc.array(fc.record({ status: fc.constantFrom(...statuses) }), { maxLength: 6 }),
    })
    fc.assert(
      fc.property(fc.array(roomArb, { maxLength: 10 }), (rooms) => {
        const beds = rooms.flatMap((r) => r.beds)
        const result = bedOccupancy(rooms)
        if (beds.length === 0) {
          expect(result).toBeNull()
          return
        }
        for (const status of statuses) {
          expect(result[status]).toBe(beds.filter((b) => b.status === status).length)
        }
        expect(result.total).toBe(beds.length)
        expect(result.occupied + result.available + result.unavailable).toBe(result.total)
      }),
      { numRuns: 100 },
    )
  })
})
