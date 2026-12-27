import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../../components/ui/Toast'
import api from '../../services/api'
import Allocation from './Allocation'

vi.mock('../../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))

const approved = [
  { id: 1, student_full_name: 'Ali Khan', student_roll_number: 'R-1', status: 'approved' },
  { id: 2, student_full_name: 'Sara Ahmed', student_roll_number: 'R-2', status: 'approved' },
]
const allocations = [
  {
    id: 7,
    application_id: 2,
    student_full_name: 'Sara Ahmed',
    student_roll_number: 'R-2',
    room_building: 'Main',
    room_number: 'A-101',
    bed_label: 'B1',
    allocated_at: '2024-01-05T10:00:00Z',
  },
]
const rooms = [
  {
    id: 1,
    building: 'Main',
    room_number: 'A-102',
    beds: [
      { id: 30, bed_label: 'B1', status: 'available' },
      { id: 31, bed_label: 'B2', status: 'occupied' },
    ],
  },
]

const loads = (prefix) => api.get.mock.calls.filter(([url]) => url.startsWith(prefix)).length

async function renderPage() {
  api.get.mockImplementation((url) => {
    if (url.startsWith('/hostel/applications')) return Promise.resolve({ data: approved })
    if (url.startsWith('/hostel/allocations')) return Promise.resolve({ data: allocations })
    return Promise.resolve({ data: rooms })
  })
  render(
    <ToastProvider>
      <Allocation />
    </ToastProvider>,
  )
  await screen.findByRole('button', { name: 'Allocate' })
}

function fillForm() {
  fireEvent.change(screen.getByLabelText('Approved application'), { target: { value: '1' } })
  fireEvent.change(screen.getByLabelText('Available bed'), { target: { value: '30' } })
}

describe('Hostel Allocation page', () => {
  beforeEach(() => vi.resetAllMocks())

  it('lists only unallocated applications, available beds and active allocations', async () => {
    await renderPage()
    const appSelect = screen.getByLabelText('Approved application')
    expect(appSelect).toHaveTextContent('Ali Khan (R-1)')
    expect(appSelect).not.toHaveTextContent('Sara Ahmed')
    const bedSelect = screen.getByLabelText('Available bed')
    expect(bedSelect).toHaveTextContent('Main - Room A-102 - Bed B1')
    expect(bedSelect).not.toHaveTextContent('B2')
    expect(screen.getByText('Sara Ahmed')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Release' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Allocate' })).toBeDisabled()
  })

  it('submits an allocation, shows success and reloads all lists', async () => {
    await renderPage()
    api.post.mockResolvedValue({ data: {} })
    fillForm()
    fireEvent.click(screen.getByRole('button', { name: 'Allocate' }))
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith('/hostel/allocations', { application_id: 1, bed_id: 30 }),
    )
    expect(await screen.findByText('Bed allocated.')).toBeInTheDocument()
    await waitFor(() => {
      expect(loads('/hostel/applications')).toBe(2)
      expect(loads('/hostel/allocations')).toBe(2)
      expect(loads('/hostel/rooms')).toBe(2)
    })
  })

  it('shows 409 detail and keeps the selections', async () => {
    await renderPage()
    api.post.mockRejectedValue({ response: { status: 409, data: { detail: 'Bed is already allocated' } } })
    fillForm()
    fireEvent.click(screen.getByRole('button', { name: 'Allocate' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Bed is already allocated')
    expect(screen.getByLabelText('Approved application')).toHaveValue('1')
    expect(screen.getByLabelText('Available bed')).toHaveValue('30')
    expect(loads('/hostel/allocations')).toBe(1)
  })

  it('shows 422 detail messages', async () => {
    await renderPage()
    api.post.mockRejectedValue({ response: { status: 422, data: { detail: [{ msg: 'Invalid bed' }] } } })
    fillForm()
    fireEvent.click(screen.getByRole('button', { name: 'Allocate' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid bed')
  })

  it('releases an allocation and reloads', async () => {
    await renderPage()
    api.patch.mockResolvedValue({ data: {} })
    fireEvent.click(screen.getByRole('button', { name: 'Release' }))
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/hostel/allocations/7', { active: false }))
    expect(await screen.findByText('Allocation released.')).toBeInTheDocument()
    await waitFor(() => expect(loads('/hostel/allocations')).toBe(2))
  })

  it('shows the 409 detail when release fails', async () => {
    await renderPage()
    api.patch.mockRejectedValue({ response: { status: 409, data: { detail: 'Already released' } } })
    fireEvent.click(screen.getByRole('button', { name: 'Release' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Already released')
  })
})
