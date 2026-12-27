import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { quickActionsFor } from './quickActions'
import { SIDEBAR_ITEMS, sidebarItemsFor } from './sidebarItems'

describe('quickActions properties', () => {
  // Feature: ui-polish, Property 21: Quick actions point to allowed routes
  // **Validates: Requirements 7.7**
  it('Property 21: quick actions point to allowed routes', () => {
    fc.assert(
      fc.property(fc.constantFrom(...Object.keys(SIDEBAR_ITEMS)), (role) => {
        const allowed = sidebarItemsFor(role).map((item) => item.path)
        const actions = quickActionsFor(role)
        expect(actions.length).toBeGreaterThanOrEqual(2)
        for (const action of actions) {
          expect(allowed).toContain(action.path)
        }
      }),
      { numRuns: 100 },
    )
  })
})
