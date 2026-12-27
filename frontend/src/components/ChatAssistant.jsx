import { useEffect, useRef, useState } from 'react'
import { Bot, Send, Trash2, User, X } from 'lucide-react'
import api from '../services/api'
import Button from './ui/Button'
import IconButton from './ui/IconButton'
import Input from './ui/Input'
import TypingIndicator from './TypingIndicator'
import { toSentenceCase } from '../config/assistantSuggestions'

// Plain text only (no HTML). Keeps line breaks and wraps long unbroken strings.
const TEXT_CLASSES = 'min-w-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere]'

export const MAX_QUESTION_LENGTH = 500

/**
 * Shared AI assistant chat UI. History lives in component state only.
 * A 401 is handled by the Axios interceptor in services/api.js.
 * variant: 'page' (bordered card) or 'panel' (embedded in the floating widget).
 */
export default function ChatAssistant({
  suggestions = [],
  title = 'AI Campus Assistant',
  variant = 'page',
  autoFocus = false,
  onClose,
}) {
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

  const clearConversation = () => setMessages([])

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

  const isPanel = variant === 'panel'

  return (
    <section
      data-variant={variant}
      className={`flex h-full min-w-0 flex-col bg-surface ${
        isPanel ? '' : 'rounded-xl border border-neutral-200 shadow-sm'
      }`}
    >
      <header className="flex items-start justify-between gap-2 border-b border-neutral-200 p-4">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900">{title}</h2>
          <p className="mt-1 text-sm text-neutral-600">
            Decision support only, cannot change records.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <IconButton
            icon={Trash2}
            label="Clear conversation"
            onClick={clearConversation}
            disabled={loading || messages.length === 0}
          />
          {onClose && <IconButton icon={X} label="Close assistant" onClick={onClose} />}
        </div>
      </header>

      <div
        className={`min-w-0 flex-1 space-y-3 overflow-y-auto overflow-x-hidden p-4 ${
          isPanel ? 'min-h-48' : 'min-h-64 max-h-96'
        }`}
        role="log"
        aria-live="polite"
        aria-label="Conversation"
        data-testid="chat-history"
      >
        {messages.length === 0 && !loading && (
          <p className="text-sm text-neutral-600">Ask a question or pick a suggestion below.</p>
        )}
        {messages.map((m) => {
          if (m.role === 'user') {
            return (
              <div key={m.id} className="flex min-w-0 items-end justify-end gap-2">
                <p className={`max-w-[80%] ${TEXT_CLASSES} rounded-lg bg-primary-600 px-3 py-2 text-white`}>
                  {m.text}
                </p>
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-200 text-neutral-700"
                  aria-hidden="true"
                >
                  <User className="h-4 w-4" />
                </span>
              </div>
            )
          }
          if (m.role === 'error') {
            return (
              <div
                key={m.id}
                role="alert"
                className="min-w-0 break-words rounded-lg border border-danger-600 bg-danger-50 p-3 text-danger-700 [overflow-wrap:anywhere]"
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
            <div key={m.id} className="flex min-w-0 items-end justify-start gap-2">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-100 text-primary-700"
                aria-hidden="true"
              >
                <Bot className="h-4 w-4" />
              </span>
              <div className="min-w-0 max-w-[80%] rounded-lg bg-neutral-100 px-3 py-2 text-neutral-900">
                {m.fallback && (
                  <p className="mb-1 inline-block rounded bg-warning-100 px-2 py-0.5 text-xs font-medium text-warning-800">
                    Temporary service problem
                  </p>
                )}
                <p className={TEXT_CLASSES}>{m.text}</p>
              </div>
            </div>
          )
        })}
        {loading && <TypingIndicator />}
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
              className="max-w-full break-words rounded-full border border-neutral-300 px-3 py-1 text-left text-sm text-neutral-700 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex min-w-0 gap-2 border-t border-neutral-200 p-3">
        <div className="min-w-0 flex-1">
          <Input
            type="text"
            value={input}
            onChange={handleChange}
            maxLength={MAX_QUESTION_LENGTH}
            placeholder="Type your question"
            ariaLabel="Question"
            autoFocus={autoFocus}
          />
        </div>
        <Button type="submit" leftIcon={Send} disabled={loading || !input.trim()}>
          Send
        </Button>
      </form>
    </section>
  )
}

