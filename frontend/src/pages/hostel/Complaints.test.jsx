import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../../components/ui/Toast'
import api from '../../services/api'
import Complaints from './Complaints'

vi.mock('../../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))

const complaints = [
  {
    id: 1,
    student_full_name: 'Ali Khan',
    student_roll_number: 'R-1',
    room_number: 'A-101',
    bed_label: 'B1',
    description: 'Leaking tap',
    status: 'open',
    assigned_to: null,
    resolution_note: null,
    created_at: '2024-01-01T10:00:00Z',
  },
  {
    id: 2,
    student_full_name: 'Sara Ahmed',
    student_roll_number: 'R-2',
    room_number: null,
    bed_label: null,
    description: 'Noisy fan',
    status: 'in_progress',
    assigned_to: { id: 5, full_name: 'Warden One' },
    resolution_note: null,
    created_at: '2024-01-02T10:00:00Z',
  },
  {
    id: 3,
    student_full_name: 'Omar Raza',
    student_roll_number: 'R-3',
    room_number: 'B-2',
    bed_label: 'B2',
    description: 'Broken lock',
    status: 'resolved',
    assigned_to: null,
    resolution_note: 'Lock replaced',
    created_at: '2024-01-03T10:00:00Z',
  },
]

const rowOf = (name) => screen.getByText(name).closest('tr')
const complaintLoads = () => api.get.mock.calls.filter(([url]) => url.startsWith('/hostel/complaints')).length

async function renderPage() {
  api.get.mockImplementation((url) =>
    Promise.resolve({ data: url === '/hostel/me' ? { user_id: 5 } : complaints }),
  )
  render(
    <ToastProvider>
      <Complaints />
    </ToastProvider>,
  )
  await screen.findByText('Ali Khan')
  await waitFor(() => expect(within(rowOf('Ali Khan')).getByRole('button', { name: 'Assign to me' })).toBeEnabled())
}

describe('Hostel Complaints page', () => {
  beforeEach(() => vi.resetAllMocks())

  it('renders complaints with row-specific controls', async () => {
    await renderPage()
    expect(within(rowOf('Ali Khan')).getByRole('button', { name: 'Start progress' })).toBeInTheDocument()
    expect(within(rowOf('Sara Ahmed')).getByRole('button', { name: 'Unassign' })).toBeInTheDocument()
    expect(within(rowOf('Sara Ahmed')).queryByRole('button', { name: 'Start progress' })).not.toBeInTheDocument()
    expect(within(rowOf('Sara Ahmed')).getByText('Warden One')).toBeInTheDocument()
    expect(within(rowOf('Omar Raza')).queryByRole('button')).not.toBeInTheDocument()
    expect(within(rowOf('Omar Raza')).getByText('Lock replaced')).toBeInTheDocument()
  })

  it('sends the status filter as a query parameter', async () => {
    await renderPage()
    fireEvent.change(screen.getByLabelText(/Status/), { target: { value: 'open' } })
    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith('/hostel/complaints?status=open', undefined),
    )
  })

  it('assigns to the current admin and reloads', async () => {
    await renderPage()
    api.patch.mockResolvedValue({ data: {} })
    fireEvent.click(within(rowOf('Ali Khan')).getByRole('button', { name: 'Assign to me' }))
    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith('/hostel/complaints/1', { assigned_to_user_id: 5 }),
    )
    expect(await screen.findByText('Complaint assigned to you.')).toBeInTheDocument()
    await waitFor(() => expect(complaintLoads()).toBe(2))
  })

  it('sets in_progress and reloads', async () => {
    await renderPage()
    api.patch.mockResolvedValue({ data: {} })
    fireEvent.click(within(rowOf('Ali Khan')).getByRole('button', { name: 'Start progress' }))
    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith('/hostel/complaints/1', { status: 'in_progress' }),
    )
    await waitFor(() => expect(complaintLoads()).toBe(2))
  })

  it('resolves with a trimmed optional note and reloads', async () => {
    await renderPage()
    api.patch.mockResolvedValue({ data: {} })
    fireEvent.click(within(rowOf('Ali Khan')).getByRole('button', { name: 'Resolve' }))
    fireEvent.change(screen.getByLabelText('Resolution note'), { target: { value: ' Fixed ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm resolve' }))
    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith('/hostel/complaints/1', {
        status: 'resolved',
        resolution_note: 'Fixed',
      }),
    )
    expect(await screen.findByText('Complaint resolved.')).toBeInTheDocument()
    await waitFor(() => expect(complaintLoads()).toBe(2))
  })

  it('resolves without a note when the field is empty', async () => {
    await renderPage()
    api.patch.mockResolvedValue({ data: {} })
    fireEvent.click(within(rowOf('Ali Khan')).getByRole('button', { name: 'Resolve' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm resolve' }))
    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith('/hostel/complaints/1', { status: 'resolved' }),
    )
  })

  it('shows 409 detail and keeps the note and resolve form', async () => {
    await renderPage()
    api.patch.mockRejectedValue({ response: { status: 409, data: { detail: 'Complaint already resolved' } } })
    fireEvent.click(within(rowOf('Ali Khan')).getByRole('button', { name: 'Resolve' }))
    fireEvent.change(screen.getByLabelText('Resolution note'), { target: { value: 'Fixed' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm resolve' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Complaint already resolved')
    expect(screen.getByLabelText('Resolution note')).toHaveValue('Fixed')
    expect(complaintLoads()).toBe(1)
  })

  it('shows 422 detail when assignment fails', async () => {
    await renderPage()
    api.patch.mockRejectedValue({ response: { status: 422, data: { detail: [{ msg: 'Invalid assignee' }] } } })
    fireEvent.click(within(rowOf('Ali Khan')).getByRole('button', { name: 'Assign to me' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid assignee')
  })
})
