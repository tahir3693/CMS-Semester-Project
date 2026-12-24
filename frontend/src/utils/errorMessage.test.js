import { describe, expect, it } from 'vitest'
import {
  CLIENT_FALLBACK_MESSAGE,
  FORBIDDEN_MESSAGE,
  NETWORK_MESSAGE,
  SERVER_MESSAGE,
  UNAUTHORIZED_MESSAGE,
  UNKNOWN_MESSAGE,
  getErrorMessage,
} from './errorMessage'

const err = (status, data) => ({ response: { status, data } })

describe('getErrorMessage', () => {
  const table = [
    ['no response (network)', { message: 'Network Error' }, 'network', NETWORK_MESSAGE],
    ['undefined error', undefined, 'network', NETWORK_MESSAGE],
    ['401', err(401, { detail: 'Not authenticated' }), 'unauthorized', UNAUTHORIZED_MESSAGE],
    ['403', err(403, { detail: 'Forbidden role' }), 'forbidden', FORBIDDEN_MESSAGE],
    ['404 string detail', err(404, { detail: 'Course not found' }), 'client', 'Course not found'],
    ['422 string detail', err(422, { detail: 'Invalid marks' }), 'client', 'Invalid marks'],
    [
      '422 array detail',
      err(422, { detail: [{ loc: ['body', 'x'], msg: 'bad', type: 'value_error' }] }),
      'client',
      CLIENT_FALLBACK_MESSAGE,
    ],
    ['422 object detail', err(422, { detail: { a: 1 } }), 'client', CLIENT_FALLBACK_MESSAGE],
    ['404 empty string detail', err(404, { detail: '  ' }), 'client', CLIENT_FALLBACK_MESSAGE],
    ['404 no body', err(404, undefined), 'client', CLIENT_FALLBACK_MESSAGE],
    ['500 hides detail', err(500, { detail: 'Traceback: secret' }), 'server', SERVER_MESSAGE],
    ['503', err(503, null), 'server', SERVER_MESSAGE],
    ['400 other status', err(400, { detail: 'raw' }), 'unknown', UNKNOWN_MESSAGE],
    ['409 other status', err(409, { detail: 'raw' }), 'unknown', UNKNOWN_MESSAGE],
  ]

  it.each(table)('%s', (_name, error, kind, message) => {
    expect(getErrorMessage(error)).toEqual({ kind, message })
  })

  it('never exposes raw server text for 5xx', () => {
    expect(getErrorMessage(err(500, { detail: 'Traceback' })).message).not.toMatch(/Traceback/)
  })
})
