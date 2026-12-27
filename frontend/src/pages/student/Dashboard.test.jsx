import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../services/api'
import Dashboard from './Dashboard'

vi.mock('../../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))

const base = {
  profile: { full_name: 'Ali Khan', email: 'ali@example.com', roll_number: 'R-1', program: 'BSSE' },
  enrolled_courses_count: 2,
  overall_attendance_percentage: '80.00',
  latest_results: [],
  latest_announcements: [],
  hostel_application: null,
}

function load(overrides) {
  api.get.mockResolvedValue({ data: { ...base, ...overrides } })
  render(<MemoryRouter><Dashboard /></MemoryRouter>)
}

describe('Student Dashboard page', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows the empty results state', async () => {
    load({})
    expect(await screen.findByText('No published results yet.')).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith('/students/me/dashboard', undefined)
  })

  it('shows "No application submitted" when there is no application', async () => {
    load({ hostel_application: null })
    expect(await screen.findByText('No application submitted')).toBeInTheDocument()
  })

  it('shows the rejection reason for a rejected application', async () => {
    load({ hostel_application: { status: 'rejected', rejection_reason: 'Incomplete documents' } })
    expect(await screen.findByText(/Incomplete documents/)).toBeInTheDocument()
    expect(screen.queryByText('No application submitted')).not.toBeInTheDocument()
  })
})
