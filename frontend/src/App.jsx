import { Navigate, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import { dashboardPathFor, useAuth } from './context/AuthContext'
import Login from './pages/auth/Login'
import NoPortal from './pages/auth/NoPortal'
import PortalShell from './components/PortalShell'
import StudentDashboard from './pages/student/Dashboard'
import StudentAttendance from './pages/student/Attendance'
import FacultyDashboard from './pages/faculty/Dashboard'
import FacultyMarkAttendance from './pages/faculty/MarkAttendance'
import HostelDashboard from './pages/hostel/Dashboard'
import HostelApplications from './pages/hostel/Applications'

function Home() {
  const { token, role } = useAuth()
  return <Navigate to={token && role ? dashboardPathFor(role) : '/login'} replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/student"
        element={<ProtectedRoute allowedRoles={['student']}><PortalShell /></ProtectedRoute>}
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<StudentDashboard />} />
        <Route path="attendance" element={<StudentAttendance />} />
        <Route path="*" element={<Navigate to="/student/dashboard" replace />} />
      </Route>
      <Route
        path="/faculty"
        element={<ProtectedRoute allowedRoles={['faculty']}><PortalShell /></ProtectedRoute>}
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<FacultyDashboard />} />
        <Route path="attendance" element={<FacultyMarkAttendance />} />
        <Route path="*" element={<Navigate to="/faculty/dashboard" replace />} />
      </Route>
      <Route
        path="/hostel"
        element={<ProtectedRoute allowedRoles={['hostel_admin']}><PortalShell /></ProtectedRoute>}
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<HostelDashboard />} />
        <Route path="applications" element={<HostelApplications />} />
        <Route path="*" element={<Navigate to="/hostel/dashboard" replace />} />
      </Route>
      <Route
        path="/no-portal"
        element={<ProtectedRoute allowedRoles={['system_admin']}><NoPortal /></ProtectedRoute>}
      />
      <Route path="*" element={<Home />} />
    </Routes>
  )
}
