import { Bot } from 'lucide-react'

/** Animated "assistant is thinking" row. Motion is disabled under reduced motion. */
export default function TypingIndicator() {
  return (
    <div role="status" className="flex items-end gap-2">
      <span
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-100 text-primary-700"
        aria-hidden="true"
      >
        <Bot className="h-4 w-4" />
      </span>
      <div className="flex items-center gap-1 rounded-lg bg-neutral-100 px-3 py-3" aria-hidden="true">
        <span className="h-2 w-2 rounded-full bg-neutral-500 motion-safe:animate-bounce" />
        <span
          className="h-2 w-2 rounded-full bg-neutral-500 motion-safe:animate-bounce"
          style={{ animationDelay: '150ms' }}
        />
        <span
          className="h-2 w-2 rounded-full bg-neutral-500 motion-safe:animate-bounce"
          style={{ animationDelay: '300ms' }}
        />
      </div>
      <span className="sr-only">Assistant is thinking...</span>
    </div>
  )
}


