import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import ResourceState from './ResourceState'
import {
  NETWORK_MESSAGE,
  FORBIDDEN_MESSAGE,
  CLIENT_FALLBACK_MESSAGE,
  SERVER_MESSAGE,
} from '../utils/errorMessage'

const httpError = (status, data) => ({ response: { status, data } })

describe('ResourceState', () => {
  it('shows a loading indicator', () => {
    render(<ResourceState loading>content</ResourceState>)
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
    expect(screen.queryByText('content')).toBeNull()
  })

  it('shows network error and calls onRetry when Retry is clicked', async () => {
    const onRetry = vi.fn()
    render(<ResourceState error={{ message: 'Network Error' }} onRetry={onRetry} />)
    expect(screen.getByText(NETWORK_MESSAGE)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('shows a permission message with no Retry for 403', () => {
    render(<ResourceState error={httpError(403, { detail: 'Forbidden role' })} />)
    expect(screen.getByText(FORBIDDEN_MESSAGE)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
  })

  it('shows string detail for 404 without Retry', () => {
    render(<ResourceState error={httpError(404, { detail: 'Course not found' })} />)
    expect(screen.getByText('Course not found')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
  })

  it('shows a generic message for 422 with non-string detail', () => {
    const detail = [{ loc: ['body', 'email'], msg: 'field required', type: 'missing' }]
    render(<ResourceState error={httpError(422, { detail })} />)
    expect(screen.getByText(CLIENT_FALLBACK_MESSAGE)).toBeInTheDocument()
    expect(screen.queryByText(/field required/)).toBeNull()
    expect(screen.queryByText(/loc|missing/)).toBeNull()
  })

  it('hides technical text for 500 and offers Retry', () => {
    const data = { detail: 'Traceback (most recent call last): sqlalchemy.exc.OperationalError' }
    render(<ResourceState error={httpError(500, data)} onRetry={() => {}} />)
    expect(screen.getByText(SERVER_MESSAGE)).toBeInTheDocument()
    expect(screen.queryByText(/Traceback|sqlalchemy/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })

  it('renders nothing for 401', () => {
    const { container } = render(<ResourceState error={httpError(401, { detail: 'x' })} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the empty state with title and hint', () => {
    render(<ResourceState empty emptyTitle="announcements" emptyHint="Check back later">content</ResourceState>)
    expect(screen.getByText('No announcements yet.')).toBeInTheDocument()
    expect(screen.getByText('Check back later')).toBeInTheDocument()
    expect(screen.queryByText('content')).toBeNull()
  })

  it('renders children when there is no loading, error or empty state', () => {
    render(<ResourceState>content</ResourceState>)
    expect(screen.getByText('content')).toBeInTheDocument()
  })
})
