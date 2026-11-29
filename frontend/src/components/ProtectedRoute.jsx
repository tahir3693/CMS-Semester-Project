import { Navigate } from 'react-router-dom'
import { dashboardPathFor, useAuth } from '../context/AuthContext'

/**
 * UI routing only. The backend enforces authorization on every request.
 * No token -> /login. Role not allowed -> that role's own dashboard.
 */
export default function ProtectedRoute({ allowedRoles, children }) {
  const { token, role } = useAuth()
  if (!token || !role) return <Navigate to="/login" replace />
  if (allowedRoles && !allowedRoles.includes(role)) {
    return <Navigate to={dashboardPathFor(role)} replace />
  }
  return children
}
