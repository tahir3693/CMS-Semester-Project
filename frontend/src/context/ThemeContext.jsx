import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { applyTheme, nextTheme, persistTheme, resolveInitialTheme } from '../theme/theme'
import { defaultStorage } from '../utils/safeStorage'

const FALLBACK = { theme: 'light', toggleTheme() {} }

const ThemeContext = createContext(FALLBACK)

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => resolveInitialTheme())

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  const toggleTheme = useCallback(() => {
    const next = nextTheme(theme)
    applyTheme(next)
    persistTheme(defaultStorage(), next)
    setTheme(next)
  }, [theme])

  const value = useMemo(() => ({ theme, toggleTheme }), [theme, toggleTheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  return useContext(ThemeContext)
}
