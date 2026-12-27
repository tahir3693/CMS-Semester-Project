import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../services/api'
import Dashboard from './Dashboard'

vi.mock('../../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))
vi.mock('../../components/charts/OccupancyChart', () => ({ default: () => <div /> }))
vi.mock('../../components/charts/ChartCard', () => ({ default: ({ title }) => <h2>{title}</h2> }))
vi.mock('../../components/QuickActions', () => ({ default: () => null }))

const stats = {
  total_rooms: 3,
  available_beds: 1,
  pending_applications: 2,
  open_complaints: 4,
  in_progress_complaints: 1,
  total_beds: 100,
  occupied_beds: 95,
  unavailable_beds: 0,
}
const bed = (id, status) => ({ id, bed_label: `B${id}`, status })
const rooms = [
  { id: 1, building: 'Main', room_number: '1', beds: [bed(1, 'occupied'), bed(2, 'available')] },
  { id: 2, building: 'North', room_number: '2', beds: [bed(3, 'occupied'), bed(4, 'occupied')] },
  { id: 3, building: 'North', room_number: '3', beds: [bed(5, 'available'), bed(6, 'occupied')] },
]

describe('Hostel Dashboard page', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    api.get.mockImplementation((url) =>
      Promise.resolve({ data: url === '/hostel/dashboard' ? stats : rooms }),
    )
  })

  it('shows six stat cards with no blank grid slot', async () => {
    render(<Dashboard />)
    await screen.findByText('Overall occupancy')
    for (const label of [
      'Total rooms',
      'Available beds',
      'Overall occupancy',
      'Pending applications',
      'Open complaints',
      'In progress complaints',
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }
    expect(screen.getByText('95%')).toBeInTheDocument()
  })

  it('shows overall and per-building occupancy with tone labels', async () => {
    render(<Dashboard />)
    const meters = await screen.findAllByTestId('occupancy-meter')
    expect(meters).toHaveLength(3)
    const byName = (name) => meters.find((m) => within(m).queryByText(name))
    // Overall 95/100 is Full; Main 1/2 = 50% Normal; North 3/4 = 75% Normal.
    expect(within(byName('Overall')).getByText(/\u00b7 Full/)).toBeInTheDocument()
    expect(within(byName('Main')).getByText(/\u00b7 Normal/)).toBeInTheDocument()
    expect(within(byName('North')).getByText('3 of 4 beds occupied')).toBeInTheDocument()
    expect(within(byName('Main')).getByRole('progressbar', { name: 'Main occupancy' })).toBeInTheDocument()
  })
})

