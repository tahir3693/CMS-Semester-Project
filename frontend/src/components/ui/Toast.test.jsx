import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { ToastProvider, useToast } from './Toast'
import { TOAST_DURATION_MS, MAX_TOASTS } from './toastReducer'

let api
function Grab() {
  api = useToast()
  return null
}
function setup() {
  render(
    <ToastProvider>
      <Grab />
    </ToastProvider>,
  )
}

describe('Toast', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('uses status for success/info and alert for error', () => {
    setup()
    act(() => {
      api.success('Saved')
      api.info('FYI')
      api.error('Broke')
    })
    expect(screen.getAllByRole('status')).toHaveLength(2)
    expect(screen.getByRole('alert')).toHaveTextContent('Broke')
  })

  it('auto-dismisses after the duration', () => {
    setup()
    act(() => {
      api.success('Saved')
    })
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS - 1)
    })
    expect(screen.getByText('Saved')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.queryByText('Saved')).toBeNull()
  })

  it('pauses on hover and resumes on leave', () => {
    setup()
    act(() => {
      api.success('Saved')
    })
    const toast = screen.getByRole('status')
    fireEvent.mouseEnter(toast)
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS * 3)
    })
    expect(screen.getByText('Saved')).toBeInTheDocument()
    fireEvent.mouseLeave(toast)
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS)
    })
    expect(screen.queryByText('Saved')).toBeNull()
  })

  it('dismisses through the dismiss control', () => {
    setup()
    act(() => {
      api.info('Hello')
    })
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }))
    expect(screen.queryByText('Hello')).toBeNull()
  })

  it('keeps at most the newest four toasts', () => {
    setup()
    act(() => {
      for (let i = 1; i <= MAX_TOASTS + 2; i += 1) api.info(`Msg ${i}`)
    })
    expect(screen.getAllByRole('status')).toHaveLength(MAX_TOASTS)
    expect(screen.queryByText('Msg 1')).toBeNull()
    expect(screen.getByText(`Msg ${MAX_TOASTS + 2}`)).toBeInTheDocument()
  })

  it('useToast is a no-op outside the provider', () => {
    function Outside() {
      useToast().success('x')
      return <p>ok</p>
    }
    render(<Outside />)
    expect(screen.getByText('ok')).toBeInTheDocument()
  })
})
