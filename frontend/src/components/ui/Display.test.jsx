import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { Plus } from 'lucide-react'
import { SkeletonBlock, SkeletonCards, SkeletonTable, SkeletonList, SkeletonForm } from './Skeleton'
import EmptyState from './EmptyState'
import StatCard from './StatCard'
import PageHeader from './PageHeader'

const pulses = (ui) => render(ui).container.querySelectorAll('.animate-pulse').length

describe('Skeleton', () => {
  it('is hidden from assistive tech and respects reduced motion', () => {
    const { container } = render(<SkeletonBlock />)
    const el = container.firstChild
    expect(el).toHaveAttribute('aria-hidden', 'true')
    expect(el).toHaveClass('animate-pulse', 'motion-reduce:animate-none')
  })

  it('composite skeletons render the requested number of blocks', () => {
    expect(pulses(<SkeletonCards count={3} />)).toBe(3)
    expect(pulses(<SkeletonTable rows={2} />)).toBe(3)
    expect(pulses(<SkeletonList items={5} />)).toBe(5)
    expect(pulses(<SkeletonForm fields={2} />)).toBe(5)
  })
})

describe('EmptyState', () => {
  it('shows the message, hint and action', () => {
    const onClick = vi.fn()
    render(<EmptyState itemName="courses" hint="Enroll first" action={{ label: 'Browse', onClick }} />)
    expect(screen.getByText('No courses yet.')).toBeInTheDocument()
    expect(screen.getByText('Enroll first')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Browse' }))
    expect(onClick).toHaveBeenCalled()
  })

  it('renders without hint or action', () => {
    render(<EmptyState itemName="rooms" />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('StatCard', () => {
  it('renders label, value, secondary text and trend', () => {
    render(<StatCard label="Attendance" value="90%" secondaryText="Good" trend="+2%" />)
    expect(screen.getByText('Attendance')).toBeInTheDocument()
    expect(screen.getByText('90%')).toBeInTheDocument()
    expect(screen.getByText('Good')).toBeInTheDocument()
    expect(screen.getByText('+2%')).toBeInTheDocument()
  })

  it('renders a decorative icon only when provided', () => {
    const { container, rerender } = render(<StatCard label="L" value="1" />)
    expect(container.querySelector('svg')).toBeNull()
    rerender(<StatCard label="L" value="1" icon={Plus} />)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('PageHeader', () => {
  it('renders a single h1 and sets the document title', () => {
    render(<PageHeader title="My Courses" description="All" actions={<button>Add</button>} />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('My Courses')
    expect(document.title).toBe('My Courses | University CMS')
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument()
  })
})
