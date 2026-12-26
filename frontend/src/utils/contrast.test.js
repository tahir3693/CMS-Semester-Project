import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import resolveConfig from 'tailwindcss/resolveConfig'
import tailwindConfig from '../../tailwind.config.js'
import { contrastRatio, meetsAA } from './contrast.js'
import { contrastPairs } from '../design/contrastPairs.js'

const { theme } = resolveConfig(tailwindConfig)

function resolveToken(token) {
  if (token === 'white') return '#ffffff'
  const [scale, step] = token.split('.')
  const value = theme.colors[scale]?.[step]
  if (!value) throw new Error(`Unknown color token: ${token}`)
  return value
}

const hexColor = fc
  .tuple(fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }))
  .map(([r, g, b]) => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''))

describe('contrast', () => {
  // Feature: ui-redesign, Property 4: Contrast ratio is well formed and token pairs meet AA
  // **Validates: Requirements 7.6, 10.8**
  it('ratio is symmetric, within 1..21, and 1 for equal colors', () => {
    fc.assert(
      fc.property(hexColor, hexColor, (a, b) => {
        const ab = contrastRatio(a, b)
        expect(ab).toBeCloseTo(contrastRatio(b, a), 10)
        expect(ab).toBeGreaterThanOrEqual(1)
        expect(ab).toBeLessThanOrEqual(21 + 1e-9)
        expect(contrastRatio(a, a)).toBeCloseTo(1, 10)
      }),
      { numRuns: 100 },
    )
  })

  it('every token pair in contrastPairs meets AA', () => {
    fc.assert(
      fc.property(fc.constantFrom(...contrastPairs), (pair) => {
        const ratio = contrastRatio(resolveToken(pair.foreground), resolveToken(pair.background))
        expect(meetsAA(ratio, Boolean(pair.large)), `${pair.name}: ${ratio.toFixed(2)}`).toBe(true)
      }),
      { numRuns: 100 },
    )
  })
})
