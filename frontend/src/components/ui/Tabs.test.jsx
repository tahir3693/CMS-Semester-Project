import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import Tabs from './Tabs'

const tabs = [
  { id: 'a', label: 'A', content: <p>Panel A</p> },
  { id: 'b', label: 'B', content: <p>Panel B</p> },
  { id: 'c', label: 'C', content: <p>Panel C</p> },
]

describe('Tabs', () => {
  it('renders roles, selection, aria-controls and roving tabindex', () => {
    render(<Tabs tabs={tabs} aria-label="Sections" />)
    expect(screen.getByRole('tablist', { name: 'Sections' })).toBeInTheDocument()
    const [a, b] = screen.getAllByRole('tab')
    expect(a).toHaveAttribute('aria-selected', 'true')
    expect(a).toHaveAttribute('tabindex', '0')
    expect(b).toHaveAttribute('aria-selected', 'false')
    expect(b).toHaveAttribute('tabindex', '-1')
    const panel = screen.getByRole('tabpanel')
    expect(panel).toHaveTextContent('Panel A')
    expect(a.getAttribute('aria-controls')).toBe(panel.id)
  })

  it('selects on click and reports onChange', () => {
    const onChange = vi.fn()
    render(<Tabs tabs={tabs} onChange={onChange} />)
    fireEvent.click(screen.getByRole('tab', { name: 'B' }))
    expect(onChange).toHaveBeenCalledWith('b')
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Panel B')
  })

  it('supports arrow, Home and End keys with wrap-around', () => {
    render(<Tabs tabs={tabs} />)
    const list = screen.getByRole('tablist')
    fireEvent.keyDown(list, { key: 'ArrowLeft' })
    expect(screen.getByRole('tab', { name: 'C' })).toHaveAttribute('aria-selected', 'true')
    fireEvent.keyDown(list, { key: 'ArrowRight' })
    expect(screen.getByRole('tab', { name: 'A' })).toHaveAttribute('aria-selected', 'true')
    fireEvent.keyDown(list, { key: 'End' })
    expect(screen.getByRole('tab', { name: 'C' })).toHaveFocus()
    fireEvent.keyDown(list, { key: 'Home' })
    expect(screen.getByRole('tab', { name: 'A' })).toHaveFocus()
  })
})
