import { describe, it, expect, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import * as fc from 'fast-check'
import Badge, { BADGE_TONES } from './Badge'

afterEach(cleanup)

describe('Badge property tests', () => {
  // Feature: ui-polish, Property 7: Badge renders its label with its tone
  // **Validates: Requirements 1.6**
  it('Property 7: renders the label text and the class set for its tone', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('neutral', 'primary', 'success', 'warning', 'danger'),
        fc.stringMatching(/^[A-Za-z0-9]{1,20}$/),
        (tone, label) => {
          const { container, unmount } = render(<Badge tone={tone}>{label}</Badge>)
          const el = container.firstChild
          const hasLabel = el.textContent === label
          const hasClasses = BADGE_TONES[tone].split(' ').every((c) => el.classList.contains(c))
          unmount()
          return hasLabel && hasClasses
        },
      ),
      { numRuns: 100 },
    )
  })
})
