import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../services/api'
import Applications from './Applications'

vi.mock('../../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))

const rows = [
  { id: 1, student_full_name: 'Ali Khan', student_roll_number: 'R-1', status: 'pending', rejection_reason: null, submitted_at: '2024-01-01T10:00:00Z' },
  { id: 2, student_full_name: 'Sara Ahmed', student_roll_number: 'R-2', status: 'approved', rejection_reason: null, submitted_at: '2024-01-02T10:00:00Z' },
  { id: 3, student_full_name: 'Omar Raza', student_roll_number: 'R-3', status: 'rejected', rejection_reason: 'Full', submitted_at: '2024-01-03T10:00:00Z' },
]

const rowOf = (name) => screen.getByText(name).closest('tr')

async function renderPage() {
  api.get.mockResolvedValue({ data: rows })
  render(<Applications />)
  await screen.findByText('Ali Khan')
}

describe('Hostel Applications page', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows Approve and Reject only on pending rows', async () => {
    await renderPage()
    expect(within(rowOf('Ali Khan')).getByRole('button', { name: 'Approve' })).toBeInTheDocument()
    expect(within(rowOf('Ali Khan')).getByRole('button', { name: 'Reject' })).toBeInTheDocument()
    for (const name of ['Sara Ahmed', 'Omar Raza']) {
      expect(within(rowOf(name)).queryByRole('button')).not.toBeInTheDocument()
    }
  })

  it('sends no PATCH until a reason is entered, then updates the row', async () => {
    await renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }))
    const confirm = screen.getByRole('button', { name: 'Confirm reject' })
    expect(confirm).toBeDisabled()
    fireEvent.click(confirm)
    fireEvent.change(screen.getByLabelText('Rejection reason'), { target: { value: '   ' } })
    fireEvent.click(confirm)
    expect(api.patch).not.toHaveBeenCalled()

    api.patch.mockResolvedValue({
      data: { ...rows[0], status: 'rejected', rejection_reason: 'No space' },
    })
    fireEvent.change(screen.getByLabelText('Rejection reason'), { target: { value: ' No space ' } })
    fireEvent.click(confirm)
    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith('/hostel/applications/1', {
        status: 'rejected',
        rejection_reason: 'No space',
      }),
    )
    expect(await screen.findByText('No space')).toBeInTheDocument()
    expect(within(rowOf('Ali Khan')).queryByRole('button')).not.toBeInTheDocument()
  })

  it('updates the row in place after approving', async () => {
    await renderPage()
    api.patch.mockResolvedValue({ data: { ...rows[0], status: 'approved' } })
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(within(rowOf('Ali Khan')).getByText('approved')).toBeInTheDocument())
    expect(api.patch).toHaveBeenCalledWith('/hostel/applications/1', { status: 'approved' })
    expect(within(rowOf('Ali Khan')).queryByRole('button')).not.toBeInTheDocument()
  })

  it('sends the status filter as a query parameter', async () => {
    await renderPage()
    fireEvent.change(screen.getByLabelText(/Status/), { target: { value: 'pending' } })
    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith('/hostel/applications?status=pending', undefined),
    )
  })
})
