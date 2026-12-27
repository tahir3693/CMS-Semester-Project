import { describe, expect, it } from 'vitest'
import { getMissableTone, getTone, missableLabel, toneLabel } from './getTone'

const run = (kind, cases) => cases.forEach(([v, tone]) => expect(getTone(kind, v), `${kind} ${v}`).toBe(tone))

describe('getTone', () => {
  it('attendance boundaries', () => {
    run('attendance', [[0, 'danger'], [74.99, 'danger'], [75, 'warning'], [84.99, 'warning'], [85, 'success'], [100, 'success'], ['82', 'warning'], ['90%', 'success']])
  })
  it('score boundaries', () => {
    run('score', [[49.99, 'danger'], [50, 'warning'], [69.99, 'warning'], [70, 'success']])
  })
  it('occupancy boundaries', () => {
    run('occupancy', [[0, 'success'], [84.99, 'success'], [85, 'warning'], [94.99, 'warning'], [95, 'danger'], [100, 'danger']])
  })
  it('grades handle +/- and case', () => {
    run('grade', [['A', 'success'], ['a+', 'success'], ['B-', 'success'], ['C', 'warning'], ['c+', 'warning'], ['D', 'danger'], ['F', 'danger'], ['E', 'neutral'], ['', 'neutral'], ['AA', 'neutral'], [null, 'neutral'], [4, 'neutral']])
  })
  it('statuses are case-insensitive and normalise separators', () => {
    run('status', [
      ['approved', 'success'], ['Resolved', 'success'], ['COMPLETED', 'success'], ['present', 'success'], ['paid', 'success'], ['Normal', 'success'],
      ['pending', 'warning'], ['open', 'warning'], ['in_progress', 'warning'], ['In-Progress', 'warning'], ['in progress', 'warning'], ['submitted', 'warning'], ['late', 'warning'], ['leave', 'warning'], ['Needs Attention', 'warning'],
      ['rejected', 'danger'], ['overdue', 'danger'], ['absent', 'danger'], ['failed', 'danger'], ['cancelled', 'danger'], ['At Risk', 'danger'],
      ['info', 'info'], ['new', 'info'], ['announcement', 'info'],
      ['mystery', 'neutral'], ['', 'neutral'], [null, 'neutral'], [undefined, 'neutral'],
    ])
  })
  it('non-numeric input is neutral', () => {
    for (const kind of ['attendance', 'score', 'occupancy']) {
      run(kind, [[null, 'neutral'], [undefined, 'neutral'], [NaN, 'neutral'], [Infinity, 'neutral'], ['abc', 'neutral'], ['', 'neutral'], [{}, 'neutral'], [true, 'neutral']])
    }
    expect(getTone('unknown', 50)).toBe('neutral')
  })
})

describe('toneLabel', () => {
  it('maps tones to text', () => {
    expect(['success', 'warning', 'danger'].map((t) => toneLabel('attendance', t))).toEqual(['Good', 'Fair', 'Low'])
    expect(['success', 'warning', 'danger'].map((t) => toneLabel('score', t))).toEqual(['Good', 'Fair', 'Low'])
    expect(['success', 'warning', 'danger'].map((t) => toneLabel('occupancy', t))).toEqual(['Normal', 'High', 'Full'])
    expect(toneLabel('attendance', 'neutral')).toBe('')
    expect(toneLabel('nope', 'success')).toBe('')
  })
})

describe('priority and missable tones', () => {
  it('maps priority words', () => {
    run('priority', [['high', 'danger'], ['Medium', 'warning'], ['LOW', 'success'], ['urgent', 'neutral'], [null, 'neutral']])
    expect(toneLabel('priority', 'danger')).toBe('')
  })
  it('maps classes you can still miss', () => {
    ;[[0, 'danger'], [-1, 'danger'], [1, 'warning'], [2, 'warning'], [3, 'success'], ['5', 'success'], [null, 'neutral']].forEach(
      ([v, tone]) => expect(getMissableTone(v), String(v)).toBe(tone),
    )
    expect(missableLabel(0)).toBe('None left')
    expect(missableLabel(2)).toBe('Few left')
    expect(missableLabel(3)).toBe('Safe')
    expect(missableLabel(null)).toBe('')
  })
})
