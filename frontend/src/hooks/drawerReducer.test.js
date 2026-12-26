import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { drawerReducer } from './drawerReducer'

const CLOSING = ['CLOSE', 'ESCAPE', 'BACKDROP', 'NAVIGATE', 'RESIZE_DESKTOP']
const EVENTS = ['TOGGLE', 'OPEN', ...CLOSING]

// Independent model of the transition rules.
function model(open, event) {
  if (event === 'TOGGLE') return !open
  if (event === 'OPEN') return true
  return false
}

describe('Feature: ui-redesign, Property 9: Drawer reducer transitions', () => {
  // **Validates: Requirements 6.3, 6.4, 6.6**
  it('final open value equals the fold of the transition rules', () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.array(fc.constantFrom(...EVENTS)),
        (start, events) => {
          const actual = events.reduce(drawerReducer, { open: start })
          const expected = events.reduce(model, start)
          expect(actual.open).toBe(expected)
        },
      ),
      { numRuns: 100 },
    )
  })

  it('closing events are idempotent and always close', () => {
    fc.assert(
      fc.property(fc.boolean(), fc.constantFrom(...CLOSING), (start, event) => {
        const once = drawerReducer({ open: start }, event)
        const twice = drawerReducer(once, event)
        expect(once.open).toBe(false)
        expect(twice).toEqual(once)
      }),
      { numRuns: 100 },
    )
  })
})
