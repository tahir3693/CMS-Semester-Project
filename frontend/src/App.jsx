import { Navigate, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import { dashboardPathFor, useAuth } from './context/AuthContext'
import Login from './pages/auth/Login'
import NoPortal from './pages/auth/NoPortal'
import StudentDashboard from './pages/student/Dashboard'
import FacultyDashboard from './pages/faculty/Dashboard'
import HostelDashboard from './pages/hostel/Dashboard'

function Home() {
  const { token, role } = useAuth()
  return <Navigate to={token && role ? dashboardPathFor(role) : '/login'} replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/student/*"
        element={<ProtectedRoute allowedRoles={['student']}><StudentDashboard /></ProtectedRoute>}
      />
      <Route
        path="/faculty/*"
        element={<ProtectedRoute allowedRoles={['faculty']}><FacultyDashboard /></ProtectedRoute>}
      />
      <Route
        path="/hostel/*"
        element={<ProtectedRoute allowedRoles={['hostel_admin']}><HostelDashboard /></ProtectedRoute>}
      />
      <Route
        path="/no-portal"
        element={<ProtectedRoute allowedRoles={['system_admin']}><NoPortal /></ProtectedRoute>}
      />
      <Route path="*" element={<Home />} />
    </Routes>
  )
}
