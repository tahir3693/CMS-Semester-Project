import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Table from './ui/Table'
import CardList from './CardList'
import DataTable from './DataTable'
import QuickActions from './QuickActions'
import PageHeader from './ui/PageHeader'
import StatCard from './ui/StatCard'
import { headerLabel, isNumericColumn } from '../utils/tableDisplay'
import { toSentenceCase, suggestionsFor } from '../config/assistantSuggestions'

describe('headerLabel', () => {
  it('formats raw keys and lowercase text, keeps human text', () => {
    expect(headerLabel('attendance_percentage')).toBe('Attendance Percentage')
    expect(headerLabel('name')).toBe('Name')
    expect(headerLabel('Roll No.')).toBe('Roll No.')
    expect(headerLabel('GPA')).toBe('GPA')
  })
})

describe('Table display', () => {
  const columns = [
    { key: 'full_name', header: 'full_name' },
    { key: 'marks', header: 'Marks' },
    { key: 'note', header: 'Note' },
  ]
  const rows = [
    { id: 1, full_name: 'Ali', marks: 10, note: null },
    { id: 2, full_name: 'Sara', marks: 7.5, note: '' },
  ]
  it('formats raw headers, right-aligns numbers and shows a dash for empty cells', () => {
    render(<Table columns={columns} rows={rows} />)
    expect(screen.getByRole('columnheader', { name: 'Full Name' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Marks' })).toHaveClass('text-right')
    expect(screen.getByRole('columnheader', { name: 'Note' })).not.toHaveClass('text-right')
    expect(screen.getAllByText('\u2014')).toHaveLength(2)
    expect(screen.getByText('10')).toHaveClass('text-right')
  })
  it('adds a title to long text', () => {
    const long = 'x'.repeat(60)
    render(<Table columns={[{ key: 'a', header: 'A' }]} rows={[{ id: 1, a: long }]} />)
    expect(screen.getByTitle(long)).toBeInTheDocument()
  })
  it('keeps explicit numeric flag', () => {
    expect(isNumericColumn({ key: 'a', numeric: true }, [])).toBe(true)
    expect(isNumericColumn({ key: 'a', render: () => 1 }, [{ a: 1 }])).toBe(false)
  })
})

describe('CardList and DataTable', () => {
  it('uses a dash and formatted label in cards', () => {
    render(<CardList columns={[{ key: 'room_no', header: 'room_no' }]} rows={[{ id: 1, room_no: null }]} />)
    expect(screen.getByText('Room No')).toBeInTheDocument()
    expect(screen.getByText('\u2014')).toBeInTheDocument()
  })
  it('shows the empty message', () => {
    render(<DataTable columns={[]} data={[]} emptyMessage="Nothing here." />)
    expect(screen.getByText('Nothing here.')).toBeInTheDocument()
  })
})

describe('QuickActions grid', () => {
  const make = (n) => Array.from({ length: n }, (_, i) => ({ label: `Go ${i}`, path: `/p${i}` }))
  it.each([[2, 'sm:grid-cols-2'], [3, 'sm:grid-cols-3'], [4, 'lg:grid-cols-4']])('%i items', (n, cls) => {
    render(<MemoryRouter><QuickActions actions={make(n)} /></MemoryRouter>)
    expect(screen.getByRole('list').className).toContain(cls)
  })
})

describe('PageHeader', () => {
  it('hides a description that repeats the title', () => {
    render(<PageHeader title="My Courses" description="my courses." />)
    expect(screen.queryByText('my courses.')).toBeNull()
  })
  it('shows a different description', () => {
    render(<PageHeader title="My Courses" description="Courses you are enrolled in" />)
    expect(screen.getByText('Courses you are enrolled in')).toBeInTheDocument()
  })
})

describe('StatCard tone', () => {
  it('colours the value and shows the label', () => {
    render(<StatCard label="Attendance" value="90%" tone="success" toneLabel="Good" />)
    expect(screen.getByText('90%')).toHaveClass('text-success-700')
    expect(screen.getByText('Good')).toBeInTheDocument()
  })
  it('ignores unknown tone', () => {
    render(<StatCard label="A" value="1" tone="nope" toneLabel="X" />)
    expect(screen.getByText('1')).toHaveClass('text-neutral-900')
    expect(screen.queryByText('X')).toBeNull()
  })
})

describe('assistant suggestions', () => {
  it('are sentence case', () => {
    expect(toSentenceCase('  show my GPA ')).toBe('Show my GPA')
    suggestionsFor('student').forEach((s) => expect(s[0]).toBe(s[0].toUpperCase()))
  })
})
