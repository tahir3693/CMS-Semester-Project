import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import api from '../services/api'
import AssistantWidget from './AssistantWidget'

beforeEach(() => {
  vi.restoreAllMocks()
})

afterEach(cleanup)

const openButton = () => screen.getByRole('button', { name: 'Open AI assistant' })
const panel = () => document.getElementById('assistant-panel')

describe('AssistantWidget', () => {
  it('is closed at first and opens with the input focused', async () => {
    const user = userEvent.setup()
    render(<AssistantWidget role="student" />)
    expect(openButton()).toHaveAttribute('aria-expanded', 'false')
    expect(openButton()).toHaveAttribute('aria-controls', 'assistant-panel')
    expect(panel()).toHaveAttribute('hidden')
    await user.click(openButton())
    const close = screen.getByRole('button', { name: 'Close AI assistant' })
    expect(close).toHaveAttribute('aria-expanded', 'true')
    expect(panel()).not.toHaveAttribute('hidden')
    expect(screen.getByRole('dialog', { name: 'AI assistant' })).toBeInTheDocument()
    expect(screen.getByLabelText('Question')).toHaveFocus()
  })

  it('closes with Escape and returns focus to the floating button', async () => {
    const user = userEvent.setup()
    render(<AssistantWidget role="student" />)
    await user.click(openButton())
    await user.keyboard('{Escape}')
    expect(panel()).toHaveAttribute('hidden')
    expect(openButton()).toHaveFocus()
  })

  it('closes with the panel close control', async () => {
    const user = userEvent.setup()
    render(<AssistantWidget role="faculty" />)
    await user.click(openButton())
    await user.click(screen.getByRole('button', { name: 'Close assistant' }))
    expect(panel()).toHaveAttribute('hidden')
    expect(openButton()).toHaveFocus()
  })

  it('sends a suggested question for the role', async () => {
    const user = userEvent.setup()
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { answer: 'You are fine.', fallback: false } })
    render(<AssistantWidget role="student" />)
    await user.click(openButton())
    await user.click(screen.getByRole('button', { name: 'What is my attendance in each course?' }))
    expect(post).toHaveBeenCalledWith('/ai/ask', { question: 'What is my attendance in each course?' })
    expect(await screen.findByText('You are fine.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Which students in my courses are at risk?' })).toBeNull()
  })

  it('shows the typing indicator while waiting', async () => {
    const user = userEvent.setup()
    let resolve
    vi.spyOn(api, 'post').mockReturnValue(new Promise((r) => (resolve = r)))
    render(<AssistantWidget role="faculty" />)
    await user.click(openButton())
    await user.click(screen.getByRole('button', { name: 'Which students have low marks?' }))
    expect(screen.getByRole('status')).toHaveTextContent('Assistant is thinking...')
    resolve({ data: { answer: 'done', fallback: false } })
    await screen.findByText('done')
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('clears the conversation', async () => {
    const user = userEvent.setup()
    vi.spyOn(api, 'post').mockResolvedValue({ data: { answer: 'done', fallback: false } })
    render(<AssistantWidget role="student" />)
    await user.click(openButton())
    await user.click(screen.getByRole('button', { name: 'What are my latest results?' }))
    await screen.findByText('done')
    await user.click(screen.getByRole('button', { name: 'Clear conversation' }))
    expect(screen.queryByText('done')).toBeNull()
  })

  it('keeps the conversation when closed and reopened', async () => {
    const user = userEvent.setup()
    vi.spyOn(api, 'post').mockResolvedValue({ data: { answer: 'kept', fallback: false } })
    render(<AssistantWidget role="student" />)
    await user.click(openButton())
    await user.click(screen.getByRole('button', { name: 'What are my latest results?' }))
    await screen.findByText('kept')
    await user.keyboard('{Escape}')
    await user.click(openButton())
    expect(screen.getByText('kept')).toBeInTheDocument()
  })

  it('shows an error with Retry that resends the question', async () => {
    const user = userEvent.setup()
    const post = vi
      .spyOn(api, 'post')
      .mockRejectedValueOnce({ response: { status: 500 } })
      .mockResolvedValueOnce({ data: { answer: 'Recovered', fallback: false } })
    render(<AssistantWidget role="student" />)
    await user.click(openButton())
    await user.click(screen.getByRole('button', { name: 'What are my latest results?' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('Recovered')).toBeInTheDocument()
    expect(post).toHaveBeenCalledTimes(2)
  })
})
