import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { readBoolean, writeBoolean } from './safeStorage'

const KEY = 'cms-sidebar-collapsed'

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => void data.set(k, String(v)),
  }
}

const throwingStorage = {
  getItem() {
    throw new Error('denied')
  },
  setItem() {
    throw new Error('denied')
  },
}

describe('safeStorage', () => {
  // Feature: ui-polish, Property 17: Sidebar collapse persistence round trip
  it('Property 17: Sidebar collapse persistence round trip', () => {
    // **Validates: Requirements 3.10**
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.string().filter((s) => s !== 'true' && s !== 'false'),
        (value, junk) => {
          const storage = memoryStorage()
          writeBoolean(KEY, value, storage)
          const roundTrip = readBoolean(KEY, storage) === value
          const invalid = readBoolean(KEY, memoryStorage({ [KEY]: junk })) === false
          const throwing = readBoolean(KEY, throwingStorage) === false
          return roundTrip && invalid && throwing
        },
      ),
      { numRuns: 100 },
    )
  })

  it('does not throw when writing to a throwing storage', () => {
    expect(writeBoolean(KEY, true, throwingStorage)).toBe(false)
  })
})
