export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Returns an object with `email` and/or `password` messages; empty when valid. */
export function validateLogin({ email, password } = {}) {
  const errors = {}
  const trimmed = String(email ?? '').trim()
  if (!trimmed) errors.email = 'Enter your email address.'
  else if (!EMAIL_PATTERN.test(trimmed)) errors.email = 'Enter a valid email address.'
  if (!password) errors.password = 'Enter your password.'
  return errors
}