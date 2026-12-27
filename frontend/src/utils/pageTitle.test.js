import { describe, it } from 'vitest'
import * as fc from 'fast-check'
import { pageTitleFor } from './pageTitle'
import { SIDEBAR_ITEMS } from '../config/sidebarItems'

describe('pageTitleFor', () => {
  // Feature: ui-polish, Property 14: Top bar title equals the sidebar label
  it('Property 14: Top bar title equals the sidebar label', () => {
    // **Validates: Requirements 3.4**
    const entries = Object.entries(SIDEBAR_ITEMS).flatMap(([role, items]) =>
      items.map((item) => ({ role, item })),
    )
    fc.assert(
      fc.property(fc.constantFrom(...entries), ({ role, item }) => {
        return pageTitleFor(role, item.path) === item.label
      }),
      { numRuns: 100 },
    )
  })
})
