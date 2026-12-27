import { describe, expect, it } from 'vitest'
import { formatDate, formatDateTime, formatNumber, formatPercent, formatScore, formatTime } from './formatNumber'

const D = '\u2014'

describe('number formatting', () => {
  it('formatScore', () => {
    expect(formatScore(22, 30)).toBe('22 / 30')
    expect(formatScore(22.0, 30.0)).toBe('22 / 30')
    expect(formatScore('22.00', '30.00')).toBe('22 / 30')
    expect(formatScore(22.5, 30)).toBe('22.5 / 30')
    expect(formatScore(null, 30)).toBe(D)
    expect(formatScore(18, null)).toBe('18')
  })
  it('formatPercent', () => {
    expect(formatPercent(85)).toBe('85%')
    expect(formatPercent(85.0)).toBe('85%')
    expect(formatPercent(74.9)).toBe('74.9%')
    expect(formatPercent(74.96)).toBe('75%')
    expect(formatPercent(0)).toBe('0%')
    for (const v of [null, undefined, '', NaN, 'x']) expect(formatPercent(v)).toBe(D)
  })
  it('formatNumber', () => {
    expect(formatNumber(3)).toBe('3')
    expect(formatNumber(3.456)).toBe('3.46')
    expect(formatNumber('2.50')).toBe('2.5')
    expect(formatNumber(null)).toBe(D)
  })
})

describe('date and time formatting', () => {
  it('formatDate does not shift date-only strings', () => {
    expect(formatDate('2025-03-12')).toBe('12 Mar 2025')
    expect(formatDate('2025-01-01')).toBe('1 Jan 2025')
    expect(formatDate('2025-12-31')).toBe('31 Dec 2025')
  })
  it('formatDate handles datetimes and Date objects', () => {
    expect(formatDate(new Date(2025, 2, 12, 23, 30))).toBe('12 Mar 2025')
    expect(formatDate('2025-03-12T10:00:00')).toBe('12 Mar 2025')
  })
  it('invalid dates give an em dash', () => {
    for (const v of [null, undefined, '', '  ', 'nope', '2025-02-31', new Date('x'), {}]) expect(formatDate(v)).toBe(D)
  })
  it('formatDateTime', () => {
    expect(formatDateTime('2025-03-12T14:30:00')).toBe('12 Mar 2025, 14:30')
    expect(formatDateTime('2025-03-12')).toBe('12 Mar 2025')
    expect(formatDateTime(null)).toBe(D)
  })
  it('formatTime', () => {
    expect(formatTime('09:00:00')).toBe('09:00')
    expect(formatTime('9:05')).toBe('09:05')
    expect(formatTime('14:30:15.123')).toBe('14:30')
    expect(formatTime('2025-03-12T08:07:00')).toBe('08:07')
    for (const v of [null, '', '25:00', 'abc', '2025-03-12']) expect(formatTime(v)).toBe(D)
  })
})
