import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import * as fc from 'fast-check'
import Tabs from './Tabs'

afterEach(cleanup)

describe('Tabs property tests', () => {
  // Feature: ui-polish, Property 6: Tabs keyboard navigation
  // **Validates: Requirements 1.7**
  it('Property 6: arrow keys move the active tab with wrapping and keep exactly one selected', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 8 }),
        fc.nat(),
        fc.constantFrom('ArrowRight', 'ArrowLeft'),
        (count, startRaw, key) => {
          const start = startRaw % count
          const tabs = Array.from({ length: count }, (_, i) => ({
            id: `t${i}`,
            label: `Tab ${i}`,
            content: <span>content {i}</span>,
          }))
          const { unmount } = render(<Tabs tabs={tabs} defaultValue={`t${start}`} aria-label="x" />)
          const list = screen.getByRole('tablist')
          fireEvent.keyDown(list, { key })
          const expected = key === 'ArrowRight' ? (start + 1) % count : (start - 1 + count) % count
          const all = screen.getAllByRole('tab')
          const selected = all.filter((t) => t.getAttribute('aria-selected') === 'true')
          const ok = selected.length === 1 && all.indexOf(selected[0]) === expected
          unmount()
          return ok
        },
      ),
      { numRuns: 100 },
    )
  })
})
