import { describe, expect, it } from 'vitest'
import { classesCanMiss, totalsFromCourses } from './attendanceDisplay'

describe('classesCanMiss', () => {
  it('computes the misses left before dropping under 75%', () => {
    expect(classesCanMiss(30, 36)).toBe(4) // 30/40 = 75%
    expect(classesCanMiss(30, 40)).toBe(0) // exactly 75% now
    expect(classesCanMiss(20, 40)).toBe(0) // already below
    expect(classesCanMiss(10, 10)).toBe(3) // 10/13 = 76.9%
  })
  it('returns null without data', () => {
    expect(classesCanMiss(0, 0)).toBeNull()
    expect(classesCanMiss(undefined, 5)).toBeNull()
  })
  it('sums course totals', () => {
    expect(totalsFromCourses([{ present_count: 3, total_classes: 4 }, { present_count: 2, total_classes: 2 }]))
      .toEqual({ present: 5, total: 6 })
    expect(totalsFromCourses(null)).toEqual({ present: 0, total: 0 })
  })
})
