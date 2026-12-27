import { useState } from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import Modal from './Modal'
import Button from './Button'

function Harness({ onClose = () => {} }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      <Modal
        open={open}
        onClose={() => {
          onClose()
          setOpen(false)
        }}
        title="Confirm"
        footer={<button>Save</button>}
      >
        <p>Body text</p>
      </Modal>
    </>
  )
}

describe('Modal', () => {
  it('renders nothing when closed', () => {
    render(<Modal open={false} onClose={() => {}} title="T" />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('renders an accessible dialog in a portal with footer', () => {
    render(<Modal open onClose={() => {}} title="Confirm" footer={<button>Save</button>}>x</Modal>)
    const dialog = screen.getByRole('dialog', { name: 'Confirm' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog.parentElement.parentElement).toBe(document.body)
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })

  it('closes on Escape, close button and backdrop', () => {
    const onClose = vi.fn()
    render(<Modal open onClose={onClose} title="T">x</Modal>)
    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }))
    fireEvent.click(screen.getByTestId('modal-backdrop'))
    expect(onClose).toHaveBeenCalledTimes(3)
  })

  it('runs a danger footer action', () => {
    const onConfirm = vi.fn()
    render(
      <Modal
        open
        onClose={() => {}}
        title="Reject"
        footer={<Button variant="danger" onClick={onConfirm}>Reject application</Button>}
      >
        Sure?
      </Modal>,
    )
    const btn = screen.getByRole('button', { name: 'Reject application' })
    expect(btn).toHaveClass('bg-danger-600')
    fireEvent.click(btn)
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('moves focus in, wraps Tab, locks scroll and returns focus', () => {
    render(<Harness />)
    const opener = screen.getByRole('button', { name: 'Open' })
    opener.focus()
    fireEvent.click(opener)
    const close = screen.getByRole('button', { name: 'Close dialog' })
    expect(close).toHaveFocus()
    expect(document.body).toHaveClass('overflow-hidden')

    screen.getByRole('button', { name: 'Save' }).focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(close).toHaveFocus()
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(screen.getByRole('button', { name: 'Save' })).toHaveFocus()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.body).not.toHaveClass('overflow-hidden')
    expect(opener).toHaveFocus()
  })
})
