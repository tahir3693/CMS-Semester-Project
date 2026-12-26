import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import {
  findHardcodedColors,
  findArbitrarySpacing,
  findForbiddenDependencies,
} from './designRules'

const RUNS = { numRuns: 100 }

// ---------- shared generators ----------
const hexDigit = fc.constantFrom(...'0123456789abcdefABCDEF'.split(''))
const hexLiteral = fc
  .constantFrom(3, 4, 6, 8)
  .chain((n) => fc.array(hexDigit, { minLength: n, maxLength: n }))
  .map((d) => `#${d.join('')}`)
const num = fc.integer({ min: 0, max: 255 })
const fnLiteral = fc.oneof(
  fc.tuple(num, num, num).map(([a, b, c]) => `rgb(${a}, ${b}, ${c})`),
  fc.tuple(num, num, num, fc.double({ min: 0, max: 1, noNaN: true })).map(([a, b, c, d]) => `rgba(${a}, ${b}, ${c}, ${d})`),
  fc.tuple(num, num, num).map(([h, s, l]) => `hsl(${h}, ${s}%, ${l}%)`),
  fc.tuple(num, num, num).map(([h, s, l]) => `hsla(${h}, ${s}%, ${l}%, 0.5)`),
  fc.tuple(num, num, num).map(([a, b, c]) => `oklch(${a}% ${b} ${c})`),
  fc.tuple(num, num, num).map(([a, b, c]) => `hwb(${a} ${b}% ${c}%)`),
)
const colorUtility = fc.constantFrom('bg', 'text', 'border', 'ring', 'fill', 'stroke', 'shadow')
const arbitraryColor = fc
  .tuple(colorUtility, fc.oneof(hexLiteral, fnLiteral))
  .map(([u, v]) => `${u}-[${v}]`)
const colorLiteral = fc.oneof(hexLiteral, fnLiteral, arbitraryColor)

// Color-free text: ordinary words and token class names. No '#' and no '(' characters.
const tokenClass = fc.constantFrom(
  'bg-primary-600', 'text-neutral-900', 'border-neutral-200', 'bg-success-100',
  'text-danger-800', 'p-4', 'mx-2', 'gap-6', 'rounded-xl', 'shadow-card', 'lg:flex', 'hover:bg-primary-700',
)
const word = fc.stringMatching(/^[a-z0-9]{1,10}$/)
const colorFreeText = fc
  .array(fc.oneof(word, tokenClass), { maxLength: 12 })
  .map((parts) => parts.join(' '))

describe('designRules property tests', () => {
  // Feature: ui-redesign, Property 1: Hardcoded colors are detected exactly
  // **Validates: Requirements 2.7, 2.8**
  describe('Property 1: Hardcoded colors are detected exactly', () => {
    it('returns an empty list for text built from words and token classes', () => {
      fc.assert(
        fc.property(colorFreeText, (text) => {
          expect(findHardcodedColors(text)).toEqual([])
        }),
        RUNS,
      )
    })

    it('inserting a color literal into color-free text makes the result non-empty and includes it', () => {
      fc.assert(
        fc.property(colorFreeText, colorFreeText, colorLiteral, (before, after, literal) => {
          const text = `${before} ${literal} ${after}`
          const result = findHardcodedColors(text)
          expect(result.length).toBeGreaterThan(0)
          expect(result.some((r) => literal.includes(r) || r.includes(literal))).toBe(true)
        }),
        RUNS,
      )
    })

    it('finds exactly the inserted literals when several are inserted', () => {
      fc.assert(
        fc.property(fc.array(fc.oneof(hexLiteral, fnLiteral), { minLength: 1, maxLength: 5 }), (literals) => {
          const text = literals.join(' words ')
          expect(findHardcodedColors(text)).toEqual(literals)
        }),
        RUNS,
      )
    })
  })

  // Feature: ui-redesign, Property 2: Arbitrary spacing values are detected exactly
  // **Validates: Requirements 3.4, 3.5**
  describe('Property 2: Arbitrary spacing values are detected exactly', () => {
    const prefix = fc.constantFrom(
      'p', 'px', 'py', 'pt', 'pr', 'pb', 'pl', 'm', 'mx', 'my', 'mt', 'mr', 'mb', 'ml',
      'gap', 'gap-x', 'gap-y', 'space-x', 'space-y',
    )
    const bracketValue = fc.oneof(
      fc.integer({ min: 1, max: 500 }).map((n) => `${n}px`),
      fc.integer({ min: 1, max: 50 }).map((n) => `${n}rem`),
      fc.integer({ min: 1, max: 50 }).map((n) => `${n}%`),
    )
    const standardStep = fc.constantFrom('0', '0.5', '1', '1.5', '2', '3', '4', '5', '6', '8', '10', '12', '16', 'px')
    const arbitrary = fc.tuple(prefix, bracketValue).map(([p, v]) => `${p}-[${v}]`)
    const standard = fc.tuple(prefix, standardStep).map(([p, s]) => `${p}-${s}`)

    it('flags every arbitrary spacing utility', () => {
      fc.assert(
        fc.property(fc.array(arbitrary, { minLength: 1, maxLength: 6 }), (classes) => {
          expect(findArbitrarySpacing(classes.join(' '))).toEqual(classes)
        }),
        RUNS,
      )
    })

    it('flags nothing when only standard Spacing_Scale steps are used', () => {
      fc.assert(
        fc.property(fc.array(fc.oneof(standard, tokenClass), { maxLength: 8 }), (classes) => {
          expect(findArbitrarySpacing(classes.join(' '))).toEqual([])
        }),
        RUNS,
      )
    })

    it('flags exactly the arbitrary ones in a mixed class string', () => {
      fc.assert(
        fc.property(
          fc.array(fc.oneof(arbitrary.map((c) => ({ c, bad: true })), standard.map((c) => ({ c, bad: false }))), {
            maxLength: 10,
          }),
          (items) => {
            const text = items.map((i) => i.c).join(' ')
            expect(findArbitrarySpacing(text)).toEqual(items.filter((i) => i.bad).map((i) => i.c))
          },
        ),
        RUNS,
      )
    })
  })

  // Feature: ui-redesign, Property 3: Forbidden dependency check
  // **Validates: Requirements 1.5, 10.2**
  describe('Property 3: Forbidden dependency check', () => {
    const allowed = ['tailwindcss', 'postcss', 'autoprefixer', 'lucide-react', 'recharts']
    const nonUi = ['axios', 'react', 'react-dom', 'react-router-dom', 'vite', 'vitest', 'jsdom', 'fast-check']
    const forbidden = [
      '@mui/material', '@mui/icons-material', '@chakra-ui/react', 'antd', '@headlessui/react',
      '@radix-ui/react-dialog', 'react-bootstrap', 'bootstrap', 'styled-components', '@emotion/react',
      'sass', '@fortawesome/react-fontawesome', 'react-icons', 'heroicons', '@heroicons/react',
      'chart.js', 'react-chartjs-2', 'victory', '@nivo/core', 'd3', '@fontsource/inter',
      '@tailwindcss/forms', 'clsx', 'framer-motion',
    ]
    const depMap = (names) => Object.fromEntries(names.map((n) => [n, '^1.0.0']))
    const subset = (pool) => fc.subarray(pool)

    it('returns exactly the forbidden names from a mixed dependency map', () => {
      fc.assert(
        fc.property(subset(allowed), subset(nonUi), subset(forbidden), (a, n, f) => {
          const names = [...a, ...n, ...f]
          const result = findForbiddenDependencies(depMap(names))
          expect([...result].sort()).toEqual([...f].sort())
        }),
        RUNS,
      )
    })

    it('never returns allowed or non-UI packages', () => {
      fc.assert(
        fc.property(subset(allowed), subset(nonUi), (a, n) => {
          expect(findForbiddenDependencies(depMap([...a, ...n]))).toEqual([])
        }),
        RUNS,
      )
    })

    it('treats a package.json-like object the same as a flat map', () => {
      fc.assert(
        fc.property(subset(nonUi), subset(forbidden), (n, f) => {
          const result = findForbiddenDependencies({ dependencies: depMap(n), devDependencies: depMap(f) })
          expect([...result].sort()).toEqual([...f].sort())
        }),
        RUNS,
      )
    })
  })

  describe('unit examples', () => {
    it('ignores link fragments and detects common color literals', () => {
      expect(findHardcodedColors('<a href="#main">skip</a>')).toEqual([])
      expect(findHardcodedColors('bg-[#fff] text-[rgb(1,2,3)]')).toEqual(['#fff', 'rgb(1,2,3)'])
    })
  })
})
