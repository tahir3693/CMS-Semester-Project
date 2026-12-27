import { describe, expect, it } from 'vitest'
import { formatLabel, KNOWN_ACRONYMS } from './formatLabel'

describe('formatLabel', () => {
  it.each([
    ['quiz', 'Quiz'],
    ['in_progress', 'In Progress'],
    ['hostel_admin', 'Hostel Admin'],
    ['needs-attention', 'Needs Attention'],
    ['  too   many   spaces ', 'Too Many Spaces'],
    ['SHOUTING', 'Shouting'],
    ['cs501', 'CS501'],
    ['CS501 data_structures', 'CS501 Data Structures'],
    ['seng1234', 'SENG1234'],
    ['cgpa', 'CGPA'],
    ['my gpa', 'My GPA'],
    ['bsse', 'BSSE'],
    ['fyp_ai', 'FYP AI'],
    ['pm', 'PM'],
  ])('%s -> %s', (input, expected) => {
    expect(formatLabel(input)).toBe(expected)
  })

  it('returns an em dash for empty values', () => {
    for (const v of [null, undefined, '', '   ', '_', ' - ']) expect(formatLabel(v)).toBe('\u2014')
  })

  it('stringifies non-strings and does not touch the original', () => {
    expect(formatLabel(42)).toBe('42')
    expect(formatLabel(true)).toBe('True')
    const original = 'in_progress'
    formatLabel(original)
    expect(original).toBe('in_progress')
  })

  it('exposes the acronym list', () => {
    expect(KNOWN_ACRONYMS).toEqual(expect.arrayContaining(['GPA', 'BSSE', 'FYP', 'AM']))
  })
})
