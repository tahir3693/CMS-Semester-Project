import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { palette, darkPalette } from '../../tailwind.config.js'
import { contrastRatio, meetsAA } from './contrast.js'
import { pairsForTheme, THEMES } from '../design/contrastPairs.js'

const palettes = { light: palette, dark: darkPalette }

function resolveToken(token, theme) {
  if (token === 'white') return '#ffffff'
  if (token === 'surface') return palettes[theme].surface
  const [scale, step] = token.split('.')
  const value = palettes[theme][scale]?.[step]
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

  // Feature: ui-polish, Property 3: Token pairs meet AA contrast in both themes
  // **Validates: Requirements 2.8, 11.2, 12.8**
  it.each(THEMES)('every %s token pair meets AA', (theme) => {
    const pairs = pairsForTheme(theme)
    expect(pairs.length).toBeGreaterThan(0)
    fc.assert(
      fc.property(fc.constantFrom(...pairs), (pair) => {
        const ratio = contrastRatio(resolveToken(pair.foreground, theme), resolveToken(pair.background, theme))
        expect(meetsAA(ratio, Boolean(pair.large)), `[${theme}] ${pair.name}: ${ratio.toFixed(2)}`).toBe(true)
      }),
      { numRuns: 100 },
    )
  })
})
