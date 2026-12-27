import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { toastReducer, MAX_TOASTS } from './toastReducer'

const toastArb = fc.record({
  id: fc.uuid(),
  type: fc.constantFrom('success', 'error', 'info'),
  message: fc.string({ minLength: 1 }),
})
const uniqueToasts = fc.uniqueArray(toastArb, { selector: (t) => t.id, maxLength: MAX_TOASTS })

describe('toastReducer properties', () => {
  // Feature: ui-polish, Property 4: Dismissing a toast removes only that toast
  // **Validates: Requirements 5.5**
  it('Property 4: dismissing a toast removes only that toast', () => {
    fc.assert(
      fc.property(uniqueToasts, toastArb, fc.nat(), (list, outsider, pick) => {
        if (list.length > 0) {
          const target = list[pick % list.length]
          const next = toastReducer(list, { type: 'DISMISS', id: target.id })
          expect(next).toEqual(list.filter((t) => t.id !== target.id))
        }
        if (!list.some((t) => t.id === outsider.id)) {
          expect(toastReducer(list, { type: 'DISMISS', id: outsider.id })).toEqual(list)
        }
      }),
      { numRuns: 100 },
    )
  })

  // Feature: ui-polish, Property 5: Toast list is capped at four, keeping the newest
  // **Validates: Requirements 5.6**
  it('Property 5: toast list is capped at four, keeping the newest', () => {
    fc.assert(
      fc.property(fc.array(toastArb, { maxLength: 20 }), (toasts) => {
        const result = toasts.reduce((state, toast) => toastReducer(state, { type: 'ADD', toast }), [])
        expect(result.length).toBeLessThanOrEqual(4)
        expect(result).toEqual(toasts.slice(-4))
      }),
      { numRuns: 100 },
    )
  })
})
