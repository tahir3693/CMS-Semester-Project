export const ASSISTANT_SUGGESTIONS = {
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

export function suggestionsFor(role) {
  return ASSISTANT_SUGGESTIONS[role] ?? []
}