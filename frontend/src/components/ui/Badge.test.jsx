import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import Badge, { BADGE_TONES } from './Badge'

describe('Badge', () => {
  it('renders its label with the tone classes', () => {
    render(<Badge tone="success">Paid</Badge>)
    const el = screen.getByText('Paid')
    for (const c of BADGE_TONES.success.split(' ')) expect(el).toHaveClass(c)
  })

  it('falls back to neutral for an unknown tone', () => {
    render(<Badge tone="nope">X</Badge>)
    expect(screen.getByText('X')).toHaveClass('bg-neutral-100')
  })
})
