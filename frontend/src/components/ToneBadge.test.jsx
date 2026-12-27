import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ToneBadge from './ToneBadge'
import ProgressBar from './ProgressBar'
import { toneTextClass } from '../utils/toneClasses'
import { BADGE_TONES } from './ui/Badge'

describe('ToneBadge', () => {
  it('shows value, tone label and an accessible name', () => {
    const { container } = render(<ToneBadge kind="attendance" value={82} />)
    expect(screen.getByText('82% \u00b7 Fair')).toBeInTheDocument()
    expect(screen.getByText('Attendance 82 percent, Fair')).toHaveClass('sr-only')
    expect(container.firstChild.className).toContain(BADGE_TONES.warning)
  })
  it('uses danger and success tones', () => {
    const a = render(<ToneBadge kind="score" value={40} />)
    expect(a.container.firstChild.className).toContain(BADGE_TONES.danger)
    expect(screen.getByText('40% \u00b7 Low')).toBeInTheDocument()
    a.unmount()
    render(<ToneBadge kind="occupancy" value={50} />)
    expect(screen.getByText('50% \u00b7 Normal')).toBeInTheDocument()
  })
  it('formats grades and statuses', () => {
    const a = render(<ToneBadge kind="grade" value="a+" />)
    expect(screen.getByText('A+ \u00b7 Good')).toBeInTheDocument()
    a.unmount()
    render(<ToneBadge kind="status" value="in_progress" />)
    expect(screen.getByText('In Progress \u00b7 Fair')).toBeInTheDocument()
  })
  it('handles a custom label, hidden value and missing data', () => {
    const a = render(<ToneBadge kind="attendance" value={90} label="CS501" showValue={false} />)
    expect(screen.getByText('CS501 \u00b7 Good')).toBeInTheDocument()
    a.unmount()
    const b = render(<ToneBadge kind="attendance" value={null} />)
    expect(screen.getByText('Attendance not available')).toBeInTheDocument()
    expect(b.container.firstChild.className).toContain(BADGE_TONES.neutral)
  })
})

describe('ProgressBar', () => {
  it('exposes progressbar semantics and tone fill', () => {
    render(<ProgressBar value={60} tone="success" label="Attendance" />)
    const bar = screen.getByRole('progressbar', { name: 'Attendance' })
    expect(bar).toHaveAttribute('aria-valuenow', '60')
    expect(bar).toHaveAttribute('aria-valuemin', '0')
    expect(bar).toHaveAttribute('aria-valuemax', '100')
    expect(bar.firstChild).toHaveStyle({ width: '60%' })
    expect(bar.firstChild.className).toContain('bg-success-600')
  })
  it('clamps width to 0-100', () => {
    const a = render(<ProgressBar value={150} tone="danger" label="x" />)
    expect(screen.getByRole('progressbar').firstChild).toHaveStyle({ width: '100%' })
    a.unmount()
    render(<ProgressBar value={-5} label="x" />)
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
    expect(screen.getByRole('progressbar').firstChild).toHaveStyle({ width: '0%' })
  })
})

describe('toneTextClass', () => {
  it('returns light and dark classes per tone', () => {
    expect(toneTextClass('success')).toBe('text-success-700 dark:text-success-100')
    expect(toneTextClass('danger')).toContain('dark:text-danger-100')
    expect(toneTextClass('bogus')).toBe(toneTextClass('neutral'))
  })
})
