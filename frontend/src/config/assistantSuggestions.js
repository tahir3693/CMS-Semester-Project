const SUGGESTION_BASE = {
  student: [
    'What is my attendance in each course?',
    'How many classes can I still miss in each course?',
    'What are my latest results?',
    'What is my hostel application status?',
  ],
  faculty: [
    'Which students in my courses are at risk?',
    'Which students have low attendance?',
    'Which students have low marks?',
  ],
}

/** Sentence case for chips: first letter upper-case, the rest untouched (keeps acronyms and course codes). */
export function toSentenceCase(text) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim()
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''
}

export const ASSISTANT_SUGGESTIONS = Object.fromEntries(
  Object.entries(SUGGESTION_BASE).map(([role, list]) => [role, list.map(toSentenceCase)]),
)

export function suggestionsFor(role) {
  return ASSISTANT_SUGGESTIONS[role] ?? []
}
