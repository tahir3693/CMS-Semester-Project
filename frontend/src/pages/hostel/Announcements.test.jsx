import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../../components/ui/Toast'
import api from '../../services/api'
import Announcements from './Announcements'

vi.mock('../../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))

const rows = [{ id: 1, title: 'Water outage', body: 'Tomorrow 9am', created_at: '2024-01-01T10:00:00Z' }]

async function renderPage() {
  api.get.mockResolvedValue({ data: rows })
  render(
    <ToastProvider>
      <Announcements />
    </ToastProvider>,
  )
  await screen.findByText('Water outage')
}

describe('Hostel Announcements page', () => {
  beforeEach(() => vi.resetAllMocks())

  it('lists existing announcements', async () => {
    await renderPage()
    expect(screen.getByText('Tomorrow 9am')).toBeInTheDocument()
    expect(screen.getByText('1 Jan 2024', { exact: false })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Posted' })).toBeInTheDocument()
  })

  it('posts an announcement, clears the form and reloads', async () => {
    await renderPage()
    api.post.mockResolvedValue({ data: {} })
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Mess closed' } })
    fireEvent.change(screen.getByLabelText('Body'), { target: { value: 'Friday only' } })
    fireEvent.click(screen.getByRole('button', { name: 'Post announcement' }))
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith('/hostel/announcements', {
        title: 'Mess closed',
        body: 'Friday only',
      }),
    )
    expect(await screen.findByText('Announcement posted.')).toBeInTheDocument()
    expect(screen.getByLabelText('Title')).toHaveValue('')
    expect(screen.getByLabelText('Body')).toHaveValue('')
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2))
  })

  it('shows 422 detail and keeps the form values', async () => {
    await renderPage()
    api.post.mockRejectedValue({
      response: { status: 422, data: { detail: [{ msg: 'Title must not be blank' }] } },
    })
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: '   ' } })
    fireEvent.change(screen.getByLabelText('Body'), { target: { value: 'Some text' } })
    fireEvent.click(screen.getByRole('button', { name: 'Post announcement' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Title must not be blank')
    expect(screen.getByLabelText('Title')).toHaveValue('   ')
    expect(screen.getByLabelText('Body')).toHaveValue('Some text')
    expect(api.get).toHaveBeenCalledTimes(1)
  })

  it('shows a generic message when the error has no detail', async () => {
    await renderPage()
    api.post.mockRejectedValue(new Error('network'))
    fireEvent.click(screen.getByRole('button', { name: 'Post announcement' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong')
  })
})
