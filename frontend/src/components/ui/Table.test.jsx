import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import Table from './Table'

const columns = [
  { key: 'name', header: 'Name', sortable: true },
  { key: 'age', header: 'Age' },
]
const rows = [
  { id: 1, name: 'Ann', age: 20 },
  { id: 2, name: 'Bob', age: 21 },
]

describe('Table', () => {
  it('renders header cells and rows with a hover class', () => {
    render(<Table columns={columns} rows={rows} />)
    expect(screen.getAllByRole('columnheader')).toHaveLength(2)
    expect(screen.getByText('Ann')).toBeInTheDocument()
    const bodyRows = screen.getAllByRole('row').slice(1)
    expect(bodyRows).toHaveLength(2)
    for (const r of bodyRows) expect(r.className).toMatch(/hover:bg-/)
  })

  it('sets aria-sort only on sortable headers', () => {
    const { rerender } = render(<Table columns={columns} rows={rows} />)
    const [name, age] = screen.getAllByRole('columnheader')
    expect(name).toHaveAttribute('aria-sort', 'none')
    expect(age).not.toHaveAttribute('aria-sort')
    rerender(<Table columns={columns} rows={rows} sort={{ key: 'name', dir: 'asc' }} />)
    expect(screen.getAllByRole('columnheader')[0]).toHaveAttribute('aria-sort', 'ascending')
    rerender(<Table columns={columns} rows={rows} sort={{ key: 'name', dir: 'desc' }} />)
    expect(screen.getAllByRole('columnheader')[0]).toHaveAttribute('aria-sort', 'descending')
  })

  it('calls onSort with the column key', () => {
    const onSort = vi.fn()
    render(<Table columns={columns} rows={rows} onSort={onSort} />)
    fireEvent.click(screen.getByRole('button', { name: /Name/ }))
    expect(onSort).toHaveBeenCalledWith('name')
  })
})
