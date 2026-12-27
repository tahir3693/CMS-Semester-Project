import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import api, { TOKEN_KEY, USER_KEY } from '../services/api'
import { AuthProvider } from '../context/AuthContext'
import { sidebarItemsFor } from '../config/sidebarItems'
import App from '../App'
import ChatAssistant, { MAX_QUESTION_LENGTH } from './ChatAssistant'
import StudentAssistant from '../pages/student/Assistant'
import FacultyAssistant from '../pages/faculty/Assistant'

afterEach(cleanup)

beforeEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

function seedSession(role) {
  localStorage.setItem(TOKEN_KEY, 'tok')
  localStorage.setItem(USER_KEY, JSON.stringify({ email: 'x@example.test', role }))
}

function renderAt(path) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </AuthProvider>,
  )
}

function deferred() {
  let resolve, reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('Assistant sidebar entry and routes (Req 15.1-15.4)', () => {
  it.each([
    ['student', '/student/assistant'],
    ['faculty', '/faculty/assistant'],
  ])('%s has an Assistant sidebar entry', (role, path) => {
    const entry = sidebarItemsFor(role).find((i) => i.label === 'Assistant')
    expect(entry).toEqual({ label: 'Assistant', path })
  })

  it('hostel_admin has no Assistant entry', () => {
    expect(sidebarItemsFor('hostel_admin').some((i) => i.label === 'Assistant')).toBe(false)
  })

  it.each([
    ['student', '/student/assistant'],
    ['faculty', '/faculty/assistant'],
  ])('%s sees the chat page at %s', (role, path) => {
    seedSession(role)
    renderAt(path)
    expect(screen.getByRole('heading', { name: 'AI Campus Assistant' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Assistant' })).toHaveAttribute('aria-current', 'page')
  })

  it('redirects a faculty user away from the student assistant route', () => {
    seedSession('faculty')
    renderAt('/student/assistant')
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'AI Campus Assistant' })).not.toBeInTheDocument()
  })

  it('redirects a student away from the faculty assistant route', () => {
    seedSession('student')
    renderAt('/faculty/assistant')
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
  })

  it.each(['/student/assistant', '/faculty/assistant'])(
    'redirects an unauthenticated visitor from %s to login',
    (path) => {
      renderAt(path)
      expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    },
  )
})

describe('Chat input and submit (Req 16.1-16.4)', () => {
  it('appends the question then the answer in order and clears the input', async () => {
    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValue({ data: { answer: 'You are at 80%.', fallback: false } })
    render(<ChatAssistant />)
    await userEvent.type(screen.getByLabelText('Question'), '  My attendance?  ')
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))

    const history = screen.getByTestId('chat-history')
    const answer = await within(history).findByText('You are at 80%.')
    const question = within(history).getByText('My attendance?')
    expect(question.compareDocumentPosition(answer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(post).toHaveBeenCalledWith('/ai/ask', { question: 'My attendance?' })
    expect(screen.getByLabelText('Question')).toHaveValue('')
  })

  it('disables Send for blank or whitespace-only input', async () => {
    render(<ChatAssistant />)
    const send = screen.getByRole('button', { name: 'Send' })
    expect(send).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Question'), '   ')
    expect(send).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Question'), 'x')
    expect(send).toBeEnabled()
  })

  it('limits the input to 500 characters', async () => {
    render(<ChatAssistant />)
    const input = screen.getByLabelText('Question')
    expect(input).toHaveAttribute('maxlength', String(MAX_QUESTION_LENGTH))
    expect(MAX_QUESTION_LENGTH).toBe(500)
    await userEvent.click(input)
    await userEvent.paste('a'.repeat(600))
    expect(input.value).toHaveLength(500)
  })
})

describe('Suggested questions (Req 17.1-17.4)', () => {
  it('student page shows its suggestions and sends one on click', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { answer: 'ok', fallback: false } })
    render(<StudentAssistant />)
    const btn = screen.getByRole('button', { name: 'What is my attendance in each course?' })
    expect(screen.queryByRole('button', { name: 'Which students in my courses are at risk?' })).toBeNull()
    await userEvent.click(btn)
    expect(post).toHaveBeenCalledWith('/ai/ask', { question: 'What is my attendance in each course?' })
    expect(await screen.findByText('ok')).toBeInTheDocument()
  })

  it('faculty page shows its suggestions and sends one on click', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { answer: 'ok', fallback: false } })
    render(<FacultyAssistant />)
    expect(screen.queryByRole('button', { name: 'What is my attendance in each course?' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Which students in my courses are at risk?' }))
    expect(post).toHaveBeenCalledWith('/ai/ask', { question: 'Which students in my courses are at risk?' })
    expect(await screen.findByText('ok')).toBeInTheDocument()
  })

  it('disables suggestions and Send while a request is loading', async () => {
    const d = deferred()
    vi.spyOn(api, 'post').mockReturnValue(d.promise)
    render(<ChatAssistant suggestions={['Q1', 'Q2']} />)
    await userEvent.click(screen.getByRole('button', { name: 'Q1' }))
    expect(screen.getByRole('button', { name: 'Q1' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Q2' })).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Question'), 'more')
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    d.resolve({ data: { answer: 'done', fallback: false } })
    expect(await screen.findByText('done')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Q2' })).toBeEnabled()
  })
})

describe('Request states and notes (Req 16.7, 16.8, 18.1-18.3, 18.5, 18.6)', () => {
  it('shows a loading indicator while waiting, then removes it', async () => {
    const d = deferred()
    vi.spyOn(api, 'post').mockReturnValue(d.promise)
    render(<ChatAssistant suggestions={['Q1']} />)
    await userEvent.click(screen.getByRole('button', { name: 'Q1' }))
    expect(screen.getByRole('status')).toBeInTheDocument()
    d.resolve({ data: { answer: 'done', fallback: false } })
    await screen.findByText('done')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('labels a fallback answer as a temporary service problem', async () => {
    vi.spyOn(api, 'post').mockResolvedValue({ data: { answer: 'Sorry, try later.', fallback: true } })
    render(<ChatAssistant suggestions={['Q1']} />)
    await userEvent.click(screen.getByRole('button', { name: 'Q1' }))
    expect(await screen.findByText('Sorry, try later.')).toBeInTheDocument()
    expect(screen.getByText(/temporary service problem/i)).toBeInTheDocument()
  })

  it('does not show the fallback label on a normal answer', async () => {
    vi.spyOn(api, 'post').mockResolvedValue({ data: { answer: 'Fine.', fallback: false } })
    render(<ChatAssistant suggestions={['Q1']} />)
    await userEvent.click(screen.getByRole('button', { name: 'Q1' }))
    await screen.findByText('Fine.')
    expect(screen.queryByText(/temporary service problem/i)).not.toBeInTheDocument()
  })

  it('shows an error with Retry on failure and Retry resends the question', async () => {
    const post = vi
      .spyOn(api, 'post')
      .mockRejectedValueOnce({ response: { status: 500 } })
      .mockResolvedValueOnce({ data: { answer: 'Recovered', fallback: false } })
    render(<ChatAssistant suggestions={['Q1']} />)
    await userEvent.click(screen.getByRole('button', { name: 'Q1' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('Recovered')).toBeInTheDocument()
    expect(post).toHaveBeenCalledTimes(2)
    expect(post).toHaveBeenLastCalledWith('/ai/ask', { question: 'Q1' })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    // the question is not duplicated by the retry
    expect(screen.getAllByText('Q1').filter((el) => el.tagName === 'P')).toHaveLength(1)
  })

  it('exposes the history as a polite log and a labelled typing status', async () => {
    const d = deferred()
    vi.spyOn(api, 'post').mockReturnValue(d.promise)
    render(<ChatAssistant suggestions={['Q1']} />)
    const log = screen.getByRole('log')
    expect(log).toHaveAttribute('aria-live', 'polite')
    expect(log).toBe(screen.getByTestId('chat-history'))
    await userEvent.click(screen.getByRole('button', { name: 'Q1' }))
    expect(screen.getByRole('status')).toHaveTextContent('Assistant is thinking...')
    d.resolve({ data: { answer: 'done', fallback: false } })
    await screen.findByText('done')
  })

  it('clears the conversation and calls onClose', async () => {
    vi.spyOn(api, 'post').mockResolvedValue({ data: { answer: 'done', fallback: false } })
    const onClose = vi.fn()
    render(<ChatAssistant suggestions={['Q1']} variant="panel" onClose={onClose} />)
    const clear = screen.getByRole('button', { name: 'Clear conversation' })
    expect(clear).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Q1' }))
    await screen.findByText('done')
    await userEvent.click(clear)
    expect(screen.queryByText('done')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Close assistant' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('shows the decision-support note', () => {
    render(<ChatAssistant />)
    expect(screen.getByText(/decision support only/i)).toBeInTheDocument()
  })
})
