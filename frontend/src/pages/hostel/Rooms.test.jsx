import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../../components/ui/Toast'
import api from '../../services/api'
import Rooms from './Rooms'

vi.mock('../../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))

const rooms = [
  {
    id: 1,
    building: 'Main',
    room_number: 'A-101',
    capacity: 2,
    beds: [
      { id: 10, bed_label: 'B1', status: 'available', is_unavailable: false, resident_full_name: null },
      { id: 11, bed_label: 'B2', status: 'occupied', is_unavailable: false, resident_full_name: 'Ali Khan' },
    ],
  },
  {
    id: 2,
    building: 'North',
    room_number: 'N-201',
    capacity: 3,
    beds: [{ id: 20, bed_label: 'B1', status: 'unavailable', is_unavailable: true, resident_full_name: null }],
  },
]

const roomLoads = () => api.get.mock.calls.filter(([url]) => url === '/hostel/rooms').length

async function renderPage() {
  api.get.mockResolvedValue({ data: rooms })
  render(
    <ToastProvider>
      <Rooms />
    </ToastProvider>,
  )
  await screen.findByText('A-101')
}

describe('Hostel Rooms page', () => {
  beforeEach(() => vi.resetAllMocks())

  it('lists rooms with buildings and beds labeled by status', async () => {
    await renderPage()
    const row = screen.getByText('A-101').closest('tr')
    expect(within(row).getByText('Main')).toBeInTheDocument()
    expect(within(row).getByText('Available')).toBeInTheDocument()
    expect(within(row).getByText('Occupied')).toBeInTheDocument()
    expect(within(row).getByText('Ali Khan')).toBeInTheDocument()
    const north = screen.getByText('N-201').closest('tr')
    expect(within(north).getByText('Unavailable')).toBeInTheDocument()
    expect(within(row).queryByRole('button', { name: 'Mark available' })).not.toBeInTheDocument()
  })

  it('creates a room, clears the form and reloads the list', async () => {
    await renderPage()
    api.post.mockResolvedValue({ data: {} })
    const form = screen.getByRole('form', { name: 'Create room' })
    fireEvent.change(within(form).getByLabelText('Building'), { target: { value: ' East ' } })
    fireEvent.change(within(form).getByLabelText('Room number'), { target: { value: 'E-1' } })
    fireEvent.change(within(form).getByLabelText('Capacity'), { target: { value: '4' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Create room' }))

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith('/hostel/rooms', {
        building: 'East',
        room_number: 'E-1',
        capacity: 4,
      }),
    )
    expect(await screen.findByText('Room created.')).toBeInTheDocument()
    await waitFor(() => expect(roomLoads()).toBe(2))
    expect(within(form).getByLabelText('Building')).toHaveValue('')
  })

  it('shows the 409 detail and keeps the room form values', async () => {
    await renderPage()
    api.post.mockRejectedValue({ response: { status: 409, data: { detail: 'Room number already exists' } } })
    const form = screen.getByRole('form', { name: 'Create room' })
    fireEvent.change(within(form).getByLabelText('Building'), { target: { value: 'Main' } })
    fireEvent.change(within(form).getByLabelText('Room number'), { target: { value: 'A-101' } })
    fireEvent.change(within(form).getByLabelText('Capacity'), { target: { value: '2' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Create room' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Room number already exists')
    expect(within(form).getByLabelText('Building')).toHaveValue('Main')
    expect(within(form).getByLabelText('Room number')).toHaveValue('A-101')
    expect(within(form).getByLabelText('Capacity')).toHaveValue(2)
    expect(roomLoads()).toBe(1)
  })

  it('adds a bed and shows 422 detail with the label kept on failure', async () => {
    await renderPage()
    const form = screen.getByRole('form', { name: 'Add bed' })
    fireEvent.change(within(form).getByLabelText('Room'), { target: { value: '1' } })
    fireEvent.change(within(form).getByLabelText('Bed label'), { target: { value: 'B3' } })

    api.post.mockRejectedValueOnce({
      response: { status: 422, data: { detail: [{ msg: 'Room is full' }, { msg: 'Bad label' }] } },
    })
    fireEvent.click(within(form).getByRole('button', { name: 'Add bed' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Room is full; Bad label')
    expect(within(form).getByLabelText('Bed label')).toHaveValue('B3')
    expect(api.post).toHaveBeenCalledWith('/hostel/rooms/1/beds', { bed_label: 'B3' })

    api.post.mockResolvedValueOnce({ data: {} })
    fireEvent.click(within(form).getByRole('button', { name: 'Add bed' }))
    expect(await screen.findByText('Bed added.')).toBeInTheDocument()
    await waitFor(() => expect(roomLoads()).toBe(2))
  })

  it('toggles bed availability and reloads', async () => {
    await renderPage()
    api.patch.mockResolvedValue({ data: {} })
    const north = screen.getByText('N-201').closest('tr')
    fireEvent.click(within(north).getByRole('button', { name: 'Mark available' }))
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/hostel/beds/20', { is_unavailable: false }))
    await waitFor(() => expect(roomLoads()).toBe(2))

    const main = screen.getByText('A-101').closest('tr')
    fireEvent.click(within(main).getByRole('button', { name: 'Mark unavailable' }))
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/hostel/beds/10', { is_unavailable: true }))
  })

  it('shows the 409 detail when toggling fails', async () => {
    await renderPage()
    api.patch.mockRejectedValue({ response: { status: 409, data: { detail: 'Bed is occupied' } } })
    const main = screen.getByText('A-101').closest('tr')
    fireEvent.click(within(main).getByRole('button', { name: 'Mark unavailable' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Bed is occupied')
  })
})
