import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  THEME_KEY,
  applyTheme,
  nextTheme,
  persistTheme,
  readStoredTheme,
  resolveInitialTheme,
  systemTheme,
} from './theme'

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => void data.set(k, String(v)),
    data,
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
const mediaFor = (dark) => () => ({ matches: dark })
function fakeRoot() {
  const classes = new Set()
  return {
    classList: {
      toggle(name, force) {
        if (force) classes.add(name)
        else classes.delete(name)
      },
      add: (n) => classes.add(n),
      remove: (n) => classes.delete(n),
      contains: (n) => classes.has(n),
    },
    style: {},
  }
}

// Stored value: a valid theme, an arbitrary string, or absent.
const storedValue = fc.oneof(
  fc.constantFrom('light', 'dark'),
  fc.string(),
  fc.constant(undefined),
)
const themeArb = fc.constantFrom('light', 'dark')

describe('theme', () => {
  // Feature: ui-polish, Property 1: Initial theme resolution
  // **Validates: Requirements 2.4, 2.5, 2.6, 2.7**
  it('resolves stored value when valid, else the system preference, and never throws', () => {
    fc.assert(
      fc.property(storedValue, fc.boolean(), fc.boolean(), (stored, systemDark, storageThrows) => {
        const storage = storageThrows
          ? throwingStorage
          : memoryStorage(stored === undefined ? {} : { [THEME_KEY]: stored })
        const result = resolveInitialTheme({ storage, matchMedia: mediaFor(systemDark) })
        const system = systemDark ? 'dark' : 'light'
        const expected = !storageThrows && (stored === 'light' || stored === 'dark') ? stored : system
        expect(result).toBe(expected)
      }),
      { numRuns: 100 },
    )
  })

  // Feature: ui-polish, Property 2: Theme toggle round trip and persistence
  // **Validates: Requirements 2.3**
  it('toggle flips theme, root class and stored value, and two toggles restore them', () => {
    fc.assert(
      fc.property(themeArb, (start) => {
        const storage = memoryStorage()
        const root = fakeRoot()
        const toggle = (current) => {
          const next = nextTheme(current)
          applyTheme(next, root)
          persistTheme(storage, next)
          return next
        }
        applyTheme(start, root)
        persistTheme(storage, start)

        const once = toggle(start)
        expect(once).not.toBe(start)
        expect(root.classList.contains('dark')).toBe(once === 'dark')
        expect(storage.getItem(THEME_KEY)).toBe(once)

        const twice = toggle(once)
        expect(twice).toBe(start)
        expect(root.classList.contains('dark')).toBe(start === 'dark')
        expect(storage.getItem(THEME_KEY)).toBe(start)
      }),
      { numRuns: 100 },
    )
  })

  describe('unavailable localStorage', () => {
    it('reads null, persists without throwing, and falls back to the system theme', () => {
      expect(readStoredTheme(throwingStorage)).toBeNull()
      expect(() => persistTheme(throwingStorage, 'dark')).not.toThrow()
      expect(persistTheme(throwingStorage, 'dark')).toBe(false)
      expect(resolveInitialTheme({ storage: throwingStorage, matchMedia: mediaFor(true) })).toBe('dark')
      expect(resolveInitialTheme({ storage: null, matchMedia: mediaFor(false) })).toBe('light')
    })

    it('uses light when matchMedia is missing or throws', () => {
      expect(systemTheme(null)).toBe('light')
      expect(
        systemTheme(() => {
          throw new Error('x')
        }),
      ).toBe('light')
    })
  })

  describe('first-paint script in index.html', () => {
    const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8')
    const match = html.match(/<script>([\s\S]*?)<\/script>/)

    function runScript({ storage, matchMedia }) {
      const root = fakeRoot()
      const win = { localStorage: storage, matchMedia }
      new Function('window', 'document', match[1])(win, { documentElement: root })
      return { dark: root.classList.contains('dark'), colorScheme: root.style.colorScheme }
    }

    it('finds the inline script', () => {
      expect(match).not.toBeNull()
    })

    it('agrees with resolveInitialTheme for stored values, system preferences and throwing storage', () => {
      fc.assert(
        fc.property(storedValue, fc.boolean(), fc.boolean(), (stored, systemDark, storageThrows) => {
          const storage = storageThrows
            ? throwingStorage
            : memoryStorage(stored === undefined ? {} : { [THEME_KEY]: stored })
          const matchMedia = mediaFor(systemDark)
          const expected = resolveInitialTheme({ storage, matchMedia })
          const out = runScript({ storage, matchMedia })
          expect(out.dark).toBe(expected === 'dark')
          expect(out.colorScheme).toBe(expected)
        }),
        { numRuns: 100 },
      )
    })
  })
})
