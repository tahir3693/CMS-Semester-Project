import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../../components/ui/Toast'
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

const renderApplications = () =>
  render(
    <ToastProvider>
      <Applications />
    </ToastProvider>,
  )

async function renderPage() {
  api.get.mockResolvedValue({ data: rows })
  renderApplications()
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
    await waitFor(() => expect(within(rowOf('Ali Khan')).getByText('Approved')).toBeInTheDocument())
    expect(api.patch).toHaveBeenCalledWith('/hostel/applications/1', { status: 'approved' })
    expect(within(rowOf('Ali Khan')).queryByRole('button')).not.toBeInTheDocument()
  })

  describe('detail view', () => {
    const detail = (over = {}) => ({
      ...rows[0],
      student_program: 'BSSE',
      preferred_room_type: 'double',
      special_requirements: 'Ground floor',
      allocation: null,
      ...over,
    })
    const detailLoads = (id) =>
      api.get.mock.calls.filter(([url]) => url === `/hostel/applications/${id}`).length

    async function openDetail(data) {
      api.get.mockImplementation((url) =>
        Promise.resolve({ data: url === '/hostel/applications/1' ? data : rows }),
      )
      renderApplications()
      await screen.findByText('Ali Khan')
      fireEvent.click(within(rowOf('Ali Khan')).getByText('View'))
      return screen.findByRole('dialog', { name: 'Application detail' })
    }

    it('shows detail fields and Approve/Reject for a pending application', async () => {
      const section = await openDetail(detail())
      await within(section).findByText('BSSE')
      expect(within(section).getByText('Ground floor')).toBeInTheDocument()
      expect(within(section).getByText('Not allocated')).toBeInTheDocument()
      expect(within(section).getByRole('button', { name: 'Approve (detail)' })).toBeInTheDocument()
      expect(within(section).getByRole('button', { name: 'Reject (detail)' })).toBeInTheDocument()
    })

    it('hides review buttons for non-pending applications and shows the allocation', async () => {
      const section = await openDetail(
        detail({
          status: 'approved',
          allocation: { room_building: 'Main', room_number: 'A-101', bed_label: 'B1' },
        }),
      )
      await within(section).findByText('Main / Room A-101 / Bed B1')
      expect(within(section).queryByRole('button', { name: /detail\)/ })).not.toBeInTheDocument()
    })

    it('approves from the detail view and reloads detail and list', async () => {
      const section = await openDetail(detail())
      api.patch.mockResolvedValue({ data: {} })
      fireEvent.click(await within(section).findByRole('button', { name: 'Approve (detail)' }))
      await waitFor(() =>
        expect(api.patch).toHaveBeenCalledWith('/hostel/applications/1', { status: 'approved' }),
      )
      expect(await screen.findByText('Application approved.')).toBeInTheDocument()
      await waitFor(() => expect(detailLoads(1)).toBe(2))
      await waitFor(() =>
        expect(api.get.mock.calls.filter(([url]) => url === '/hostel/applications').length).toBe(2),
      )
    })

    it('shows 409 detail on reject failure and keeps the reason', async () => {
      const section = await openDetail(detail())
      fireEvent.click(await within(section).findByRole('button', { name: 'Reject (detail)' }))
      const confirm = within(section).getByRole('button', { name: 'Confirm reject (detail)' })
      expect(confirm).toBeDisabled()
      api.patch.mockRejectedValue({ response: { status: 409, data: { detail: 'Already reviewed' } } })
      fireEvent.change(within(section).getByLabelText('Detail rejection reason'), {
        target: { value: ' No space ' },
      })
      fireEvent.click(confirm)
      expect(await screen.findByRole('alert')).toHaveTextContent('Already reviewed')
      expect(api.patch).toHaveBeenCalledWith('/hostel/applications/1', {
        status: 'rejected',
        rejection_reason: 'No space',
      })
      expect(within(section).getByLabelText('Detail rejection reason')).toHaveValue(' No space ')
      expect(detailLoads(1)).toBe(1)
    })
  })

  it('sends the status filter as a query parameter', async () => {
    await renderPage()
    fireEvent.change(screen.getByLabelText(/Status/), { target: { value: 'pending' } })
    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith('/hostel/applications?status=pending', undefined),
    )
  })
})
