import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { formatDocumentTitle } from './documentTitle'

describe('formatDocumentTitle', () => {
  // Feature: ui-polish, Property 15: Document title format
  it('Property 15: Document title format', () => {
    // **Validates: Requirements 11.5**
    fc.assert(
      fc.property(fc.string(), (title) => {
        const result = formatDocumentTitle(title)
        const trimmed = title.trim()
        return trimmed ? result === `${trimmed} | University CMS` : result === 'University CMS'
      }),
      { numRuns: 100 },
    )
    expect(formatDocumentTitle('   ')).toBe('University CMS')
  })
})
