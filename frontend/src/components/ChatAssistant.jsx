import { useEffect, useRef, useState } from 'react'
import { Send } from 'lucide-react'
import api from '../services/api'
import Button from './ui/Button'
import Input from './ui/Input'

export const MAX_QUESTION_LENGTH = 500

/**
 * Shared AI assistant chat UI. History lives in component state only.
 * A 401 is handled by the Axios interceptor in services/api.js.
 */
export default function ChatAssistant({ suggestions = [], title = 'AI Campus Assistant' }) {
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const endRef = useRef(null)
  const nextId = useRef(1)

  useEffect(() => {
    if (typeof endRef.current?.scrollIntoView === 'function') {
      endRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }
  }, [messages, loading])

  const newId = () => nextId.current++

  const ask = async (rawQuestion, retryOfId = null) => {
    const question = rawQuestion.trim().slice(0, MAX_QUESTION_LENGTH)
    if (!question || loading) return
    setLoading(true)
    setMessages((prev) => {
      const base = retryOfId ? prev.filter((m) => m.id !== retryOfId) : prev
      return retryOfId ? base : [...base, { id: newId(), role: 'user', text: question }]
    })
    try {
      const { data } = await api.post('/ai/ask', { question })
      setMessages((prev) => [
        ...prev,
        { id: newId(), role: 'assistant', text: data.answer, fallback: Boolean(data.fallback) },
      ])
    } catch (err) {
      if (err.response?.status === 401) return
      setMessages((prev) => [
        ...prev,
        {
          id: newId(),
          role: 'error',
          text: 'Something went wrong. Please try again.',
          question,
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!input.trim() || loading) return
    const question = input
    setInput('')
    ask(question)
  }

  const handleChange = (e) => setInput(e.target.value.slice(0, MAX_QUESTION_LENGTH))

  return (
    <section className="flex h-full flex-col rounded-xl border border-neutral-200 bg-white shadow-sm">
      <header className="border-b border-neutral-200 p-4">
        <h2 className="text-lg font-semibold text-neutral-900">{title}</h2>
        <p className="mt-1 text-sm text-neutral-600">
          Decision support only, cannot change records.
        </p>
      </header>

      <div
        className="flex-1 space-y-3 overflow-y-auto p-4"
        style={{ minHeight: '16rem', maxHeight: '28rem' }}
        aria-live="polite"
        data-testid="chat-history"
      >
        {messages.length === 0 && !loading && (
          <p className="text-sm text-neutral-600">Ask a question or pick a suggestion below.</p>
        )}
        {messages.map((m) => {
          if (m.role === 'user') {
            return (
              <div key={m.id} className="flex justify-end">
                <p className="max-w-[80%] whitespace-pre-wrap break-words rounded-lg bg-primary-600 px-3 py-2 text-white">
                  {m.text}
                </p>
              </div>
            )
          }
          if (m.role === 'error') {
            return (
              <div
                key={m.id}
                role="alert"
                className="rounded-lg border border-danger-600 bg-danger-50 p-3 text-danger-700"
              >
                <p>{m.text}</p>
                <p className="mt-1 text-sm">Your question: {m.question}</p>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => ask(m.question, m.id)}
                  disabled={loading}
                  className="mt-2"
                >
                  Retry
                </Button>
              </div>
            )
          }
          return (
            <div key={m.id} className="flex justify-start">
              <div className="max-w-[80%] rounded-lg bg-neutral-100 px-3 py-2 text-neutral-900">
                {m.fallback && (
                  <p className="mb-1 inline-block rounded bg-warning-100 px-2 py-0.5 text-xs font-medium text-warning-800">
                    Temporary service problem
                  </p>
                )}
                <p className="whitespace-pre-wrap break-words">{m.text}</p>
              </div>
            </div>
          )
        })}
        {loading && (
          <div role="status" className="flex items-center gap-2 text-sm text-neutral-600">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-neutral-300 border-t-primary-600" />
            Assistant is thinking...
          </div>
        )}
        <div ref={endRef} />
      </div>

      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-2 border-t border-neutral-200 p-3">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              disabled={loading}
              onClick={() => ask(s)}
              className="rounded-full border border-neutral-300 px-3 py-1 text-sm text-neutral-700 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex gap-2 border-t border-neutral-200 p-3">
        <div className="flex-1">
          <Input
            type="text"
            value={input}
            onChange={handleChange}
            maxLength={MAX_QUESTION_LENGTH}
            placeholder="Type your question"
            ariaLabel="Question"
          />
        </div>
        <Button type="submit" leftIcon={Send} disabled={loading || !input.trim()}>
          Send
        </Button>
      </form>
    </section>
  )
}
