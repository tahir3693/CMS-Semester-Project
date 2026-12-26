import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import resolveConfig from 'tailwindcss/resolveConfig'
import tailwindConfig from '../tailwind.config.js'
import { findForbiddenDependencies } from './utils/designRules.js'

const root = resolve(__dirname, '..')
const read = (rel) => readFileSync(resolve(root, rel), 'utf8')
const pkg = JSON.parse(read('package.json'))
const { theme } = resolveConfig(tailwindConfig)

describe('design system: dependencies (Req 1.4, 1.5, 1.6)', () => {
  it('lists lucide-react and recharts in dependencies', () => {
    expect(pkg.dependencies).toHaveProperty('lucide-react')
    expect(pkg.dependencies).toHaveProperty('recharts')
  })

  it('has no forbidden UI dependencies', () => {
    expect(findForbiddenDependencies(pkg.dependencies)).toEqual([])
    expect(findForbiddenDependencies({ ...pkg.dependencies, ...pkg.devDependencies })).toEqual([])
  })

  it('has no font package', () => {
    const all = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
    expect(all.filter((n) => n.startsWith('@fontsource') || /fontsource|typeface/.test(n))).toEqual([])
  })
})

describe('design system: Inter font link (Req 1.6)', () => {
  it('index.html loads Inter from Google Fonts', () => {
    const html = read('index.html')
    expect(html).toMatch(/<link[^>]+href="https:\/\/fonts\.googleapis\.com\/css2\?family=Inter[^"]*"/)
  })
})

describe('design system: tailwind tokens (Req 2.1-2.6)', () => {
  const steps = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]

  it('defines primary and neutral 50-900', () => {
    for (const name of ['primary', 'neutral']) {
      for (const s of steps) expect(theme.colors[name][s], `${name}-${s}`).toBeTruthy()
    }
  })

  it('defines success, warning, danger with 50,100,500,600,700', () => {
    for (const name of ['success', 'warning', 'danger']) {
      for (const s of [50, 100, 500, 600, 700]) expect(theme.colors[name][s], `${name}-${s}`).toBeTruthy()
    }
  })

  it('uses Inter as the first sans family', () => {
    expect(theme.fontFamily.sans[0]).toBe('Inter')
  })

  it('defines card and raised shadows', () => {
    expect(theme.boxShadow.card).toBeTruthy()
    expect(theme.boxShadow.raised).toBeTruthy()
  })
})

describe('design system: base styles (Req 10.2)', () => {
  it('index.css applies body tokens', () => {
    const css = read('src/index.css')
    const body = css.match(/body\s*\{[^}]*\}/)?.[0] ?? ''
    expect(body).toContain('bg-neutral-50')
    expect(body).toContain('text-neutral-900')
    expect(css).toMatch(/html\s*\{[^}]*font-sans/)
  })
})
