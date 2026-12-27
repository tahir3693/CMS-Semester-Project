import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import {
  findArbitrarySpacing,
  findDefaultPaletteClasses,
  findHardcodedColors,
} from './utils/designRules'

// Validates: Requirements 2.7, 2.8, 3.4, 3.5, 4.4, 4.5, 10.1

// Vitest runs from the frontend directory (jsdom makes import.meta.url a non-file URL).
const FRONTEND_DIR = process.cwd()
const SRC_DIR = join(FRONTEND_DIR, 'src')

function walk(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...walk(full))
    else out.push(full)
  }
  return out
}

const isScannable = (f) => /\.jsx?$/.test(f) && !/\.test\.jsx?$/.test(f)

const files = [...walk(SRC_DIR).filter(isScannable), join(FRONTEND_DIR, 'index.html')].map((full) => ({
  full,
  rel: relative(FRONTEND_DIR, full).split(sep).join('/'),
  text: readFileSync(full, 'utf8'),
}))

function collect(finder) {
  const hits = []
  for (const f of files) for (const m of finder(f.text)) hits.push(`${f.rel}: ${m}`)
  return hits
}

describe('design rules scan', () => {
  it('scans a non-empty set of files', () => {
    expect(files.length).toBeGreaterThan(10)
  })

  it('has no hardcoded colors', () => {
    // The theme-color meta tag may carry a literal (it must equal palette.primary[600]).
    const withoutThemeColorMeta = (text) =>
      findHardcodedColors(
        text
          .split('\n')
          .filter((line) => !/<meta\s+name="theme-color"/.test(line))
          .join('\n'),
      )
    expect(collect(withoutThemeColorMeta)).toEqual([])
  })

  it('has no bg-white in non-test files', () => {
    const hits = []
    for (const f of files) {
      if (/(^|[\s"'`:])bg-white(?![\w-])/.test(f.text)) hits.push(f.rel)
    }
    expect(hits).toEqual([])
  })

  it('allows color literals only in tailwind.config.js and the theme-color meta line', () => {
    // The scanned set excludes tailwind.config.js (outside src), so every hit is a violation.
    expect(files.some((f) => f.rel === 'tailwind.config.js')).toBe(false)
    const hits = []
    for (const f of files) {
      const lines = f.text.split('\n')
      lines.forEach((line, i) => {
        if (/<meta\s+name="theme-color"/.test(line)) return
        for (const m of findHardcodedColors(line)) hits.push(`${f.rel}:${i + 1}: ${m}`)
      })
    }
    expect(hits).toEqual([])
  })

  it('has no arbitrary spacing values', () => {
    expect(collect(findArbitrarySpacing)).toEqual([])
  })

  it('has no default Tailwind palette classes', () => {
    expect(collect(findDefaultPaletteClasses)).toEqual([])
  })

  it('uses shared components instead of raw form controls in pages', () => {
    const raw = /<(input|select|textarea)(?![\w-])/g
    const hits = []
    for (const f of files) {
      if (!f.rel.startsWith('src/pages/')) continue
      for (const m of f.text.matchAll(raw)) hits.push(`${f.rel}: ${m[0]}`)
    }
    expect(hits).toEqual([])
  })
})
