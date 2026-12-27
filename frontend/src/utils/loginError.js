export const WRONG_CREDENTIALS_MESSAGE = 'Incorrect email or password. Please try again.'
export const NETWORK_MESSAGE = 'Unable to reach the server. Check your connection and try again.'

export function loginErrorMessage(message) {
  const text = typeof message === 'string' ? message.trim() : ''
  if (text === 'Invalid email or password') return WRONG_CREDENTIALS_MESSAGE
  if (text === 'Unable to reach the server.') return NETWORK_MESSAGE
  return text || 'Sign in failed. Please try again.'
}