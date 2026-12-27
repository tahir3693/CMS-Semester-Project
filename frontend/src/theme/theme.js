import { defaultStorage, readString, writeString } from '../utils/safeStorage'

export const THEME_KEY = 'cms-theme'

export function isTheme(value) {
  return value === 'light' || value === 'dark'
}

export function readStoredTheme(storage = defaultStorage()) {
  const value = readString(THEME_KEY, storage)
  return isTheme(value) ? value : null
}

export function defaultMatchMedia() {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia.bind(window)
      : null
  } catch {
    return null
  }
}

export function systemTheme(matchMedia = defaultMatchMedia()) {
  try {
    if (typeof matchMedia !== 'function') return 'light'
    const result = matchMedia('(prefers-color-scheme: dark)')
    return result && result.matches ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

export function resolveInitialTheme({ storage = defaultStorage(), matchMedia = defaultMatchMedia() } = {}) {
  return readStoredTheme(storage) ?? systemTheme(matchMedia)
}

export function applyTheme(theme, root = typeof document !== 'undefined' ? document.documentElement : null) {
  if (!root) return
  const dark = theme === 'dark'
  root.classList.toggle('dark', dark)
  root.style.colorScheme = dark ? 'dark' : 'light'
}

export function nextTheme(theme) {
  return theme === 'dark' ? 'light' : 'dark'
}

export function persistTheme(storage, theme) {
  return writeString(THEME_KEY, theme, storage)
}
