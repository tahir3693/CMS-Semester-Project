import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import SubmitButton from './SubmitButton'

describe('SubmitButton', () => {
  it('shows children and is enabled when not pending', () => {
    render(<SubmitButton>Save</SubmitButton>)
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button).toBeEnabled()
    expect(button).toHaveAttribute('type', 'submit')
  })

  it('is disabled and shows pendingLabel while pending', () => {
    render(<SubmitButton pending pendingLabel="Submitting...">Save</SubmitButton>)
    const button = screen.getByRole('button', { name: 'Submitting...' })
    expect(button).toBeDisabled()
    expect(screen.queryByText('Save')).toBeNull()
  })
})
