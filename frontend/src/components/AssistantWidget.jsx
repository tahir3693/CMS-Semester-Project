import { useCallback, useEffect, useRef, useState } from 'react'
import { MessageCircle, X } from 'lucide-react'
import ChatAssistant from './ChatAssistant'
import { suggestionsFor } from '../config/assistantSuggestions'

const PANEL_ID = 'assistant-panel'

/**
 * Floating AI assistant for student and faculty. Presentation only: the chat
 * request is made by ChatAssistant. The panel stays mounted after the first
 * open so the conversation survives closing.
 */
export default function AssistantWidget({ role }) {
  const [open, setOpen] = useState(false)
  const [everOpened, setEverOpened] = useState(false)
  const buttonRef = useRef(null)
  const panelRef = useRef(null)

  const close = useCallback(() => {
    setOpen(false)
    buttonRef.current?.focus()
  }, [])

  const toggle = () => {
    if (open) {
      close()
    } else {
      setEverOpened(true)
      setOpen(true)
    }
  }

  // Move focus to the message input each time the panel opens.
  useEffect(() => {
    if (open) panelRef.current?.querySelector('input[aria-label="Question"]')?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (e) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, close])

  return (
    <>
      <div
        id={PANEL_ID}
        ref={panelRef}
        role="dialog"
        aria-label="AI assistant"
        hidden={!open}
        className="fixed inset-x-0 bottom-0 z-40 h-[32rem] max-h-[calc(100vh-5rem)] overflow-hidden rounded-t-2xl border border-neutral-200 bg-surface shadow-lg sm:inset-x-auto sm:bottom-20 sm:right-4 sm:w-96 sm:rounded-2xl"
      >
        {everOpened && (
          <ChatAssistant
            variant="panel"
            autoFocus
            onClose={close}
            suggestions={suggestionsFor(role)}
          />
        )}
      </div>
      <button
        ref={buttonRef}
        type="button"
        aria-label={open ? 'Close AI assistant' : 'Open AI assistant'}
        aria-expanded={open}
        aria-controls={PANEL_ID}
        onClick={toggle}
        className="fixed bottom-4 right-4 z-50 inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary-600 text-white shadow-lg hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-50"
      >
        {open ? (
          <X className="h-6 w-6" aria-hidden="true" />
        ) : (
          <MessageCircle className="h-6 w-6" aria-hidden="true" />
        )}
      </button>
    </>
  )
}
