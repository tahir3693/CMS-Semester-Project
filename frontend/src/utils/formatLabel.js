// Display-only label formatting. Never use the result as a value sent to the API.
export const EMPTY_LABEL = '\u2014'

export const KNOWN_ACRONYMS = [
  'GPA', 'BSSE', 'BSCS', 'BSAI', 'AI', 'CMS', 'ID', 'CGPA', 'SE', 'CS', 'IT', 'PM', 'AM', 'FYP',
]

const COURSE_CODE = /^[A-Za-z]{2,4}\d{2,4}$/
const ACRONYM_SET = new Set(KNOWN_ACRONYMS)

function formatWord(word) {
  if (COURSE_CODE.test(word) || ACRONYM_SET.has(word.toUpperCase())) return word.toUpperCase()
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
}

export function formatLabel(value) {
  if (value === null || value === undefined) return EMPTY_LABEL
  const text = String(value).replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!text) return EMPTY_LABEL
  return text.split(' ').map(formatWord).join(' ')
}

export default formatLabel
