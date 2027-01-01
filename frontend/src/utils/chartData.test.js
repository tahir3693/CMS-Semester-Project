import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { toSeries, attendanceColorKey, summarizeSeries, withNumericFields } from './chartData'

const RUNS = { numRuns: 100 }

describe('chartData properties', () => {
  // Feature: ui-redesign, Property 6: Attendance color follows the 75 percent threshold
  // **Validates: Requirements 8.5**
  it('Property 6: Attendance color follows the 75 percent threshold', () => {
    fc.assert(
      fc.property(fc.float({ min: 0, max: 100, noNaN: true }), (value) => {
        const key = attendanceColorKey(value)
        if (value >= 75) expect(key).toBe('success')
        else if (value >= 65) expect(key).toBe('warning')
        else expect(key).toBe('danger')
        expect(key === 'success').toBe(value >= 75)
      }),
      RUNS,
    )
  })

  // Feature: ui-redesign, Property 7: Series conversion preserves valid rows
  // **Validates: Requirements 8.1, 8.4**
  it('Property 7: Series conversion preserves valid rows', () => {
    const maybe = (arb) => fc.option(arb, { nil: undefined })
    const rowArb = fc.record(
      {
        name: fc.oneof(fc.string(), fc.constant(null), fc.integer()),
        pct: fc.oneof(
          fc.double({ noNaN: false }),
          fc.integer(),
          fc.constant(null),
          fc.string(),
        ),
      },
      { requiredKeys: [] },
    )
    fc.assert(
      fc.property(fc.array(maybe(rowArb)), (rows) => {
        const series = toSeries(rows, 'name', 'pct')
        const expected = rows
          .filter(
            (r) =>
              r != null &&
              typeof r.name === 'string' &&
              typeof r.pct === 'number' &&
              Number.isFinite(r.pct),
          )
          .map((r) => ({ label: r.name, value: r.pct }))
        expect(series).toEqual(expected)
        expect(series.length).toBeLessThanOrEqual(rows.length)
      }),
      RUNS,
    )
    expect(toSeries([], 'name', 'pct')).toEqual([])
  })

  // Feature: ui-redesign, Property 8: Chart summary mentions every value
  // **Validates: Requirements 8.2**
  it('Property 8: Chart summary mentions every value', () => {
    const pointArb = fc.record({
      label: fc.string({ minLength: 1 }),
      value: fc.double({ noNaN: true, noDefaultInfinity: true }),
    })
    fc.assert(
      fc.property(fc.array(pointArb, { minLength: 1 }), (series) => {
        const text = summarizeSeries(series)
        for (const point of series) {
          expect(text).toContain(point.label)
          expect(text).toContain(String(point.value))
        }
      }),
      RUNS,
    )
  })
})

describe('withNumericFields', () => {
  it('turns API percentage strings into numbers so toSeries keeps them', () => {
    const rows = [
      { name: 'A', pct: '75.00' },
      { name: 'B', pct: 60 },
      { name: 'C', pct: null },
    ]
    expect(toSeries(rows, 'name', 'pct')).toHaveLength(1)
    expect(toSeries(withNumericFields(rows, ['pct']), 'name', 'pct')).toEqual([
      { label: 'A', value: 75 },
      { label: 'B', value: 60 },
    ])
  })
  it('does not change the input rows and ignores non-arrays', () => {
    const rows = [{ pct: '1.50' }]
    withNumericFields(rows, ['pct'])
    expect(rows[0].pct).toBe('1.50')
    expect(withNumericFields(undefined, ['pct'])).toEqual([])
  })
})
