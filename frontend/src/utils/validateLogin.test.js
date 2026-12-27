import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { validateLogin } from './validateLogin'
import { loginErrorMessage, WRONG_CREDENTIALS_MESSAGE, NETWORK_MESSAGE } from './loginError'

// Reference predicate written independently of the implementation.
const referenceEmailOk = (value) => {
  const t = value.trim()
  const at = t.indexOf('@')
  if (t === '' || /\s/.test(t) || at < 1 || t.indexOf('@', at + 1) !== -1) return false
  const domain = t.slice(at + 1)
  // The domain needs a dot that has at least one character before and after it
  // (e.g. 'b..' is valid because the second dot is the label character).
  for (let i = 1; i < domain.length - 1; i += 1) {
    if (domain[i] === '.') return true
  }
  return false
}

const emailLike = fc.oneof(
  fc.string(),
  fc.emailAddress(),
  fc.tuple(fc.string(), fc.string(), fc.string()).map(([a, b, c]) => `${a}@${b}.${c}`),
  fc.constantFrom('', '   ', 'a@b', 'a@b.', '@b.c', 'a@.c', 'a b@c.d', ' a@b.co '),
)

describe('validateLogin', () => {
  // Feature: ui-polish, Property 13: Login validation matches the reference predicate
  it('Property 13: Login validation matches the reference predicate', () => {
    // **Validates: Requirements 4.6, 4.7, 4.8**
    fc.assert(
      fc.property(emailLike, fc.string(), (email, password) => {
        const errors = validateLogin({ email, password })
        const emailInvalid = !referenceEmailOk(email)
        return (
          Object.prototype.hasOwnProperty.call(errors, 'email') === emailInvalid &&
          Object.prototype.hasOwnProperty.call(errors, 'password') === (password === '')
        )
      }),
      { numRuns: 100 },
    )
  })
})

describe('loginErrorMessage', () => {
  it('maps wrong credentials', () => {
    expect(loginErrorMessage('Invalid email or password')).toBe(WRONG_CREDENTIALS_MESSAGE)
  })

  it('maps network failures', () => {
    expect(loginErrorMessage('Unable to reach the server.')).toBe(NETWORK_MESSAGE)
  })

  it('passes other messages through and falls back when empty', () => {
    expect(loginErrorMessage('Account disabled')).toBe('Account disabled')
    expect(loginErrorMessage('')).toBe('Sign in failed. Please try again.')
    expect(loginErrorMessage(undefined)).toBe('Sign in failed. Please try again.')
  })
})
