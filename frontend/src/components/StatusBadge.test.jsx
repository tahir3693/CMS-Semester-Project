import { render, screen } from '@testing-library/react'
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import StatusBadge, { TONE_CLASS, toneForStatus } from './StatusBadge'

const STATUSES = ['pending', 'approved', 'rejected', 'open', 'in_progress', 'resolved']

describe('StatusBadge', () => {
  it('applies the tone class mapped to each status', () => {
    STATUSES.forEach((status) => {
      const { unmount } = render(<StatusBadge status={status} />)
      const el = document.querySelector(`[data-status="${status}"]`)
      expect(el.className).toContain(TONE_CLASS[toneForStatus(status)])
      expect(el.className).toContain('rounded-full')
      unmount()
    })
  })

  it('maps statuses to success, warning, danger or neutral', () => {
    expect(['approved', 'resolved', 'present', 'Normal'].map(toneForStatus)).toEqual(Array(4).fill('success'))
    expect(['pending', 'in_progress', 'leave', 'Needs Attention', 'open'].map(toneForStatus)).toEqual(Array(5).fill('warning'))
    expect(['rejected', 'absent', 'At Risk'].map(toneForStatus)).toEqual(Array(3).fill('danger'))
    expect(toneForStatus('something_else')).toBe('neutral')
  })

  it('renders a readable label', () => {
    render(<StatusBadge status="in_progress" />)
    expect(screen.getByText('In Progress')).toBeInTheDocument()
  })

  // Feature: ui-redesign, Property 5: StatusBadge tone and label
  // **Validates: Requirements 3.3, 4.2, 7.7**
  it('Property 5: shows a label, rounded-full and the tone class for any status', () => {
    const known = ['approved', 'resolved', 'present', 'pending', 'in_progress', 'leave', 'rejected', 'open', 'absent', 'Normal', 'Needs Attention', 'At Risk']
    fc.assert(
      fc.property(fc.oneof(fc.constantFrom(...known), fc.string().filter((s) => toneForStatus(s) === 'neutral' || known.includes(s))), (status) => {
        const { container, unmount } = render(<StatusBadge status={status} />)
        const el = container.firstChild
        const tone = toneForStatus(status)
        if (!known.includes(status)) expect(tone).toBe('neutral')
        const ok =
          el.textContent.trim().length > 0 &&
          el.className.includes('rounded-full') &&
          el.className.includes(TONE_CLASS[tone])
        unmount()
        return ok
      }),
      { numRuns: 100 },
    )
  })
})

