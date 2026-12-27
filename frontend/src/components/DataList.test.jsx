import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import DataList from './DataList'

function mockMatchMedia(wide) {
  window.matchMedia = (query) => ({
    matches: wide,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  })
}

const columns = [
  { key: 'name', header: 'Name', sortable: true },
  { key: 'credits', header: 'Credits', sortable: true, type: 'number' },
  { key: 'status', header: 'Status', type: 'status' },
]

function makeRows(n) {
  return Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    name: `Course ${String(i + 1).padStart(2, '0')}`,
    credits: i + 1,
    status: 'pending',
  }))
}

const sortHeader = (name) => screen.getByRole('columnheader', { name: new RegExp(name) })
const bodyNames = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell')[0].textContent)

describe('DataList', () => {
  beforeEach(() => mockMatchMedia(true))
  afterEach(() => cleanup())

  it('renders a table at desktop width', () => {
    render(<DataList columns={columns} data={makeRows(3)} />)
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('renders a labelled card list at mobile width', () => {
    mockMatchMedia(false)
    render(<DataList columns={columns} data={makeRows(3)} />)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getAllByText('Credits')).toHaveLength(3)
  })

  it('filters case-insensitively and resets to the first page on search', () => {
    render(<DataList columns={columns} data={makeRows(25)} />)
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'COURSE 0' } })
    expect(bodyNames()).toHaveLength(9)
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'course' } })
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()
  })

  it('cycles sort ascending, descending, unsorted with aria-sort', () => {
    const rows = [
      { id: 1, name: 'b', credits: 10, status: 'pending' },
      { id: 2, name: 'A', credits: 2, status: 'pending' },
      { id: 3, name: 'c', credits: 3, status: 'pending' },
    ]
    render(<DataList columns={columns} data={rows} />)
    expect(sortHeader('Credits')).toHaveAttribute('aria-sort', 'none')
    const button = within(sortHeader('Credits')).getByRole('button')
    fireEvent.click(button)
    expect(sortHeader('Credits')).toHaveAttribute('aria-sort', 'ascending')
    expect(bodyNames()).toEqual(['A', 'c', 'b'])
    fireEvent.click(button)
    expect(sortHeader('Credits')).toHaveAttribute('aria-sort', 'descending')
    expect(bodyNames()).toEqual(['b', 'c', 'A'])
    fireEvent.click(button)
    expect(sortHeader('Credits')).toHaveAttribute('aria-sort', 'none')
    expect(bodyNames()).toEqual(['b', 'A', 'c'])
  })

  it('shows pagination only above 10 rows and disables controls at the bounds', () => {
    const { unmount } = render(<DataList columns={columns} data={makeRows(10)} />)
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument()
    unmount()
    render(<DataList columns={columns} data={makeRows(11)} />)
    const prev = screen.getByRole('button', { name: 'Previous' })
    const next = screen.getByRole('button', { name: 'Next' })
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument()
    expect(prev).toBeDisabled()
    expect(next).toBeEnabled()
    expect(bodyNames()).toHaveLength(10)
    fireEvent.click(next)
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument()
    expect(next).toBeDisabled()
    expect(prev).toBeEnabled()
    expect(bodyNames()).toHaveLength(1)
  })

  it('shows an empty state naming the search text when nothing matches', () => {
    render(<DataList columns={columns} data={makeRows(5)} />)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } })
    expect(screen.getByText(/No results match "zzz"/)).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})
