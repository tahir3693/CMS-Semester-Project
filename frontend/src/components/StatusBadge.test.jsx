import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import StatusBadge from './StatusBadge'

const STATUSES = ['pending', 'approved', 'rejected', 'open', 'in_progress', 'resolved']

describe('StatusBadge', () => {
  it('uses a distinct class for each of the six statuses', () => {
    const classes = STATUSES.map((status) => {
      const { unmount } = render(<StatusBadge status={status} />)
      const el = document.querySelector(`[data-status="${status}"]`)
      const cls = el.className
      unmount()
      return cls
    })
    expect(new Set(classes).size).toBe(STATUSES.length)
  })

  it('renders a readable label', () => {
    render(<StatusBadge status="in_progress" />)
    expect(screen.getByText('In progress')).toBeInTheDocument()
  })
})
