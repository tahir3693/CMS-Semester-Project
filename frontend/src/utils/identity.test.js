import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { displayNameFromEmail, initialsFromName } from './identity'

describe('identity helpers', () => {
  // Feature: ui-polish, Property 16: Identity derivation
  it('Property 16: Identity derivation', () => {
    // **Validates: Requirements 3.5**
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.emailAddress()), (email) => {
        const name = displayNameFromEmail(email)
        const initials = initialsFromName(name)
        return (
          name.length > 0 &&
          initials.length >= 1 &&
          initials.length <= 2 &&
          initials === initials.toUpperCase()
        )
      }),
      { numRuns: 100 },
    )
  })

  it('derives a name and initials from a typical email', () => {
    expect(displayNameFromEmail('jane.doe@x.edu')).toBe('Jane Doe')
    expect(initialsFromName('Jane Doe')).toBe('JD')
  })
})
