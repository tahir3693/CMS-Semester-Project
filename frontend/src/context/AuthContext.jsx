import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import api, { TOKEN_KEY, USER_KEY } from '../services/api'

const AuthContext = createContext(null)

export const DASHBOARD_PATHS = {
  student: '/student',
  faculty: '/faculty',
  hostel_admin: '/hostel',
  system_admin: '/no-portal',
}

export function dashboardPathFor(role) {
  return DASHBOARD_PATHS[role] ?? '/login'
}

function readStoredUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY))
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY))
  const [user, setUser] = useState(() => readStoredUser())

  const login = useCallback(async (email, password) => {
    try {
      const { data } = await api.post('/auth/login', { email, password })
      const nextUser = { email, role: data.role }
      localStorage.setItem(TOKEN_KEY, data.access_token)
      localStorage.setItem(USER_KEY, JSON.stringify(nextUser))
      setToken(data.access_token)
      setUser(nextUser)
      return data.role
    } catch (err) {
      const detail = err.response?.data?.detail
      const message =
        typeof detail === 'string'
          ? detail
          : err.response
            ? 'Please check the email and password format.'
            : 'Unable to reach the server.'
      throw new Error(message)
    }
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    setToken(null)
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({ user, role: user?.role ?? null, token, login, logout }),
    [user, token, login, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
