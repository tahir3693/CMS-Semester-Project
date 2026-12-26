import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import * as fc from 'fast-check'
import EmptyState from './EmptyState'

afterEach(cleanup)

// Feature: ui-redesign, Property 12: Empty state shows icon, message and optional action
describe('EmptyState', () => {
  it('Property 12: shows icon, message and optional action', () => {
    // **Validates: Requirements 5.5, 7.5**
    const word = fc.stringMatching(/^[A-Za-z]+( [A-Za-z]+)*$/).filter((s) => s.length > 0 && s.length <= 30)
    fc.assert(
      fc.property(
        word,
        fc.option(word, { nil: undefined }),
        (itemName, label) => {
          const onClick = vi.fn()
          const action = label ? { label, onClick } : undefined
          const { container, unmount } = render(<EmptyState itemName={itemName} action={action} />)

          const svg = container.querySelector('svg')
          expect(svg).not.toBeNull()
          expect(svg.getAttribute('aria-hidden')).toBe('true')

          const p = container.querySelector('p')
          expect(p.textContent).toBe(`No ${itemName} yet.`)

          const buttons = container.querySelectorAll('button')
          if (action) {
            expect(buttons.length).toBe(1)
            expect(buttons[0].textContent).toBe(label)
            fireEvent.click(buttons[0])
            expect(onClick).toHaveBeenCalledTimes(1)
          } else {
            expect(buttons.length).toBe(0)
          }
          unmount()
        },
      ),
      { numRuns: 100 },
    )
  })
})
