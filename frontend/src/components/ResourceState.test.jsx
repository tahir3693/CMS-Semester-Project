import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import * as fc from 'fast-check'
import ResourceState from './ResourceState'
import {
  NETWORK_MESSAGE,
  FORBIDDEN_MESSAGE,
  CLIENT_FALLBACK_MESSAGE,
  SERVER_MESSAGE,
  getErrorMessage,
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

describe('ResourceState properties', () => {
  // Feature: ui-redesign, Property 10: Loading state is announced for every skeleton variant
  it('Property 10: Loading state is announced for every skeleton variant', () => {
    // **Validates: Requirements 5.3, 5.4, 7.9**
    fc.assert(
      fc.property(
        fc.constantFrom('cards', 'table', 'list', 'form', 'cards-table'),
        (variant) => {
          const { container, unmount } = render(
            <ResourceState loading skeleton={variant}>
              <span>child-content</span>
            </ResourceState>,
          )
          const statuses = screen.getAllByRole('status')
          expect(statuses).toHaveLength(1)
          const status = statuses[0]
          expect(status).toHaveAttribute('aria-busy', 'true')
          const hidden = within(status).getByText('Loading...')
          expect(hidden).toHaveClass('sr-only')
          expect(status.children.length).toBeGreaterThan(1)
          expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull()
          expect(screen.queryByText('child-content')).toBeNull()
          unmount()
        },
      ),
      { numRuns: 100 },
    )
  })

  // Feature: ui-redesign, Property 11: Error state shows a friendly message and retry exactly when allowed
  it('Property 11: Error state shows a friendly message and retry exactly when allowed', () => {
    // **Validates: Requirements 5.6, 5.7, 7.9**
    const errorArb = fc.oneof(
      fc.integer({ min: 400, max: 599 }).map((status) => ({
        status,
        error: httpError(status, { detail: 'Traceback sqlalchemy SECRET-DETAIL' }),
      })),
      fc.constant({ status: null, error: { message: 'Network Error' } }),
      fc.constant({ status: null, error: new Error('boom') }),
    )
    fc.assert(
      fc.property(errorArb, ({ status, error }) => {
        const onRetry = vi.fn()
        const { container, unmount } = render(<ResourceState error={error} onRetry={onRetry} />)
        const { kind, message } = getErrorMessage(error)

        if (status === 401) {
          expect(kind).toBe('unauthorized')
          expect(container).toBeEmptyDOMElement()
          unmount()
          return
        }

        const alert = screen.getByRole('alert')
        expect(alert).toHaveTextContent(message)
        if (status !== null && status >= 500) {
          expect(alert.textContent).not.toMatch(/Traceback|sqlalchemy|SECRET-DETAIL/)
        }

        const retry = screen.queryByRole('button', { name: 'Retry' })
        const allowed = ['network', 'server', 'unknown'].includes(kind)
        expect(retry !== null).toBe(allowed)
        if (retry) {
          retry.click()
          expect(onRetry).toHaveBeenCalledTimes(1)
        }
        unmount()
      }),
      { numRuns: 100 },
    )
  })
})
