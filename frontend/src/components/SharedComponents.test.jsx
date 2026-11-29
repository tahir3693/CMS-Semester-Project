import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import DashboardCard from './DashboardCard'
import StatCard from './StatCard'
import DataTable from './DataTable'

describe('DashboardCard', () => {
  it('renders title, description and children', () => {
    render(
      <DashboardCard title="Courses" description="Your enrolled courses">
        <span>child content</span>
      </DashboardCard>,
    )
    expect(screen.getByText('Courses')).toBeInTheDocument()
    expect(screen.getByText('Your enrolled courses')).toBeInTheDocument()
    expect(screen.getByText('child content')).toBeInTheDocument()
  })

  it('omits description when not provided', () => {
    render(<DashboardCard title="Only title" />)
    expect(screen.getByText('Only title')).toBeInTheDocument()
    expect(document.querySelector('p')).toBeNull()
  })
})

describe('StatCard', () => {
  it('renders label, value and secondary text', () => {
    render(<StatCard label="Attendance" value="82.50%" secondaryText="4 courses" />)
    expect(screen.getByText('Attendance')).toBeInTheDocument()
    expect(screen.getByText('82.50%')).toBeInTheDocument()
    expect(screen.getByText('4 courses')).toBeInTheDocument()
  })

  it('omits secondary text when not provided', () => {
    render(<StatCard label="Courses" value={5} />)
    expect(screen.getByText('5')).toBeInTheDocument()
    expect(document.querySelectorAll('p')).toHaveLength(2)
  })
})

describe('DataTable', () => {
  const columns = [
    { key: 'code', header: 'Code' },
    { key: 'title', header: 'Title' },
  ]
  const data = [
    { id: 1, code: 'CS101', title: 'Intro' },
    { id: 2, code: 'CS102', title: 'Data Structures' },
  ]

  it('renders headers and rows', () => {
    render(<DataTable columns={columns} data={data} />)
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Code', 'Title'])
    expect(screen.getAllByRole('row')).toHaveLength(3)
    expect(screen.getByText('CS102')).toBeInTheDocument()
    expect(screen.getByText('Data Structures')).toBeInTheDocument()
  })

  it('uses a custom render function for a cell', () => {
    const cols = [
      { key: 'code', header: 'Code', render: (row) => <b data-testid="custom">{row.code}!</b> },
    ]
    render(<DataTable columns={cols} data={data} />)
    const cells = screen.getAllByTestId('custom')
    expect(cells).toHaveLength(2)
    expect(cells[0]).toHaveTextContent('CS101!')
  })

  it('shows the empty message and no table when data is empty', () => {
    render(<DataTable columns={columns} data={[]} emptyMessage="Nothing here" />)
    expect(screen.getByText('Nothing here')).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('shows a default empty message', () => {
    render(<DataTable columns={columns} data={[]} />)
    expect(screen.getByText('No data available.')).toBeInTheDocument()
  })

  it('wraps the table in an overflow-x-auto container', () => {
    render(<DataTable columns={columns} data={data} />)
    expect(screen.getByRole('table').parentElement).toHaveClass('overflow-x-auto')
  })
})
