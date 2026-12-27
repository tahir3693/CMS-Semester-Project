import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import Button from './Button'

describe('Button', () => {
  it.each([
    ['primary', 'bg-primary-600'],
    ['secondary', 'bg-surface'],
    ['danger', 'bg-danger-600'],
    ['ghost', 'hover:bg-neutral-100'],
  ])('applies the %s variant', (variant, cls) => {
    render(<Button variant={variant}>Go</Button>)
    const b = screen.getByRole('button', { name: 'Go' })
    expect(b).toHaveClass(cls, 'min-h-10', 'min-w-10', 'focus-visible:ring-2')
  })

  it('calls onClick when idle', () => {
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Go</Button>)
    fireEvent.click(screen.getByRole('button'))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('ignores clicks and sets aria-busy while loading', () => {
    const onClick = vi.fn()
    render(<Button loading onClick={onClick}>Save</Button>)
    const b = screen.getByRole('button', { name: 'Save' })
    expect(b).toBeDisabled()
    expect(b).toHaveAttribute('aria-busy', 'true')
    fireEvent.click(b)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('has no aria-busy when not loading', () => {
    render(<Button>Go</Button>)
    expect(screen.getByRole('button')).not.toHaveAttribute('aria-busy')
  })
})
