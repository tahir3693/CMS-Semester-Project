import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import {
  filterRows,
  rowSearchText,
  toggleSort,
  sortRows,
  pageCount,
  paginate,
  listQueryReducer,
} from './listQuery'

const RUNS = { numRuns: 100 }
const text = fc.string({ maxLength: 12 })
const ascii = fc.stringMatching(/^[A-Za-z0-9 ]{0,8}$/)

const textColumns = [
  { key: 'name', header: 'Name' },
  { key: 'code', header: 'Code' },
  { key: 'hidden', header: 'Hidden', searchable: false },
]
const textRows = fc.array(fc.record({ name: text, code: text, hidden: text }), { maxLength: 30 })

describe('listQuery properties', () => {
  // Feature: ui-polish, Property 8: Search returns exactly the matching rows
  // **Validates: Requirements 8.1**
  it('Property 8: Search returns exactly the matching rows', () => {
    fc.assert(
      fc.property(textRows, text, (rows, query) => {
        const result = filterRows(rows, textColumns, query)
        const needle = query.trim().toLowerCase()
        const expected = needle
          ? rows.filter((r) => rowSearchText(r, textColumns).toLowerCase().includes(needle))
          : rows
        expect(result).toEqual(expected)
        // original order preserved, and each result row is an input row
        let from = 0
        for (const row of result) {
          const idx = rows.indexOf(row, from)
          expect(idx).toBeGreaterThanOrEqual(from)
          from = idx + 1
        }
        // blank query returns all rows
        expect(filterRows(rows, textColumns, '   ')).toHaveLength(rows.length)
      }),
      RUNS,
    )
  })

  // Feature: ui-polish, Property 9: Query state invariants
  // **Validates: Requirements 8.2, 8.8**
  it('Property 9: Query state invariants', () => {
    const action = fc.oneof(
      text.map((query) => ({ type: 'SEARCH', query })),
      fc.constantFrom('name', 'code').map((key) => ({ type: 'SORT', key })),
      fc.integer({ min: -50, max: 200 }).map((page) => ({ type: 'PAGE', page })),
    )
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 200 }),
        fc.integer({ min: 1, max: 25 }),
        fc.array(action, { maxLength: 20 }),
        (total, size, actions) => {
          let state = { query: '', sort: null, page: 1 }
          const max = pageCount(total, size)
          for (const a of actions) {
            state = listQueryReducer(state, a.type === 'PAGE' ? { ...a, total, size } : a)
            if (a.type === 'SEARCH') expect(state.page).toBe(1)
            expect(state.page).toBeGreaterThanOrEqual(1)
            expect(state.page).toBeLessThanOrEqual(max)
          }
        },
      ),
      RUNS,
    )
  })
  // Feature: ui-polish, Property 10: Sort cycle
  // **Validates: Requirements 8.4**
  it('Property 10: Sort cycle', () => {
    fc.assert(
      fc.property(text, text, (key, other) => {
        const s1 = toggleSort(null, key)
        const s2 = toggleSort(s1, key)
        const s3 = toggleSort(s2, key)
        expect(s1).toEqual({ key, dir: 'asc' })
        expect(s2).toEqual({ key, dir: 'desc' })
        expect(s3).toBeNull()
        if (other !== key) {
          expect(toggleSort(s1, other)).toEqual({ key: other, dir: 'asc' })
          expect(toggleSort(s2, other)).toEqual({ key: other, dir: 'asc' })
        }
      }),
      RUNS,
    )
  })

  // Feature: ui-polish, Property 11: Sorting orders correctly and keeps all rows
  // **Validates: Requirements 8.6**
  it('Property 11: Sorting orders correctly and keeps all rows', () => {
    const columns = [
      { key: 'label', header: 'Label', sortable: true },
      { key: 'amount', header: 'Amount', sortable: true, type: 'number' },
    ]
    const rows = fc.array(
      fc.record({ id: fc.nat(), label: ascii, amount: fc.integer({ min: -1000, max: 1000 }) }),
      { maxLength: 30 },
    )
    fc.assert(
      fc.property(
        rows,
        fc.constantFrom('label', 'amount'),
        fc.constantFrom('asc', 'desc'),
        (input, key, dir) => {
          const numeric = key === 'amount'
          const keyOf = (r) => (numeric ? r.amount : r.label.toLowerCase())
          const cmp = (a, b) => (numeric ? a - b : a.localeCompare(b))
          const result = sortRows(input, columns, { key, dir })
          // permutation
          expect(result).toHaveLength(input.length)
          expect([...result].sort((a, b) => a.id - b.id || a.label.localeCompare(b.label) || a.amount - b.amount))
            .toEqual([...input].sort((a, b) => a.id - b.id || a.label.localeCompare(b.label) || a.amount - b.amount))
          for (const r of result) expect(input).toContain(r)
          // ordered
          for (let i = 1; i < result.length; i += 1) {
            const c = cmp(keyOf(result[i - 1]), keyOf(result[i]))
            if (dir === 'asc') expect(c).toBeLessThanOrEqual(0)
            else expect(c).toBeGreaterThanOrEqual(0)
          }
          // descending keys are the reverse of ascending keys
          const asc = sortRows(input, columns, { key, dir: 'asc' }).map(keyOf)
          const desc = sortRows(input, columns, { key, dir: 'desc' }).map(keyOf)
          expect(desc).toEqual([...asc].reverse())
        },
      ),
      RUNS,
    )
  })

  // Feature: ui-polish, Property 12: Pagination slices and counts
  // **Validates: Requirements 8.7, 13.9**
  it('Property 12: Pagination slices and counts', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 300 }), (n) => {
        const rows = Array.from({ length: n }, (_, i) => i)
        const pages = pageCount(n, 10)
        expect(pages).toBe(Math.max(1, Math.ceil(n / 10)))
        const joined = []
        for (let p = 1; p <= pages; p += 1) {
          const slice = paginate(rows, p, 10)
          expect(slice.length).toBeLessThanOrEqual(10)
          joined.push(...slice)
        }
        expect(joined).toEqual(rows)
        // controls are required exactly when n > 10, i.e. when more than one page exists
        expect(pages > 1).toBe(n > 10)
      }),
      RUNS,
    )
  })
})
