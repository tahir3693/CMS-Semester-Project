import { Navigate, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import { dashboardPathFor, useAuth } from './context/AuthContext'
import Login from './pages/auth/Login'
import NoPortal from './pages/auth/NoPortal'
import NotFound from './pages/NotFound'
import PortalShell from './components/PortalShell'
import StudentDashboard from './pages/student/Dashboard'
import StudentAttendance from './pages/student/Attendance'
import StudentProfile from './pages/student/Profile'
import StudentCourses from './pages/student/Courses'
import StudentTimetable from './pages/student/Timetable'
import StudentResults from './pages/student/Results'
import StudentAnnouncements from './pages/student/Announcements'
import StudentHostel from './pages/student/Hostel'
import StudentComplaints from './pages/student/Complaints'
import StudentAssistant from './pages/student/Assistant'
import FacultyAssistant from './pages/faculty/Assistant'
import FacultyDashboard from './pages/faculty/Dashboard'
import FacultyMarkAttendance from './pages/faculty/MarkAttendance'
import FacultyCourses from './pages/faculty/Courses'
import FacultyMarks from './pages/faculty/Marks'
import FacultyAnnouncements from './pages/faculty/Announcements'
import FacultyTimetable from './pages/faculty/Timetable'
import FacultyInsights from './pages/faculty/Insights'
import HostelDashboard from './pages/hostel/Dashboard'
import HostelApplications from './pages/hostel/Applications'
import HostelRooms from './pages/hostel/Rooms'
import HostelAllocation from './pages/hostel/Allocation'
import HostelComplaints from './pages/hostel/Complaints'
import HostelAnnouncements from './pages/hostel/Announcements'

function Home() {
  const { token, role } = useAuth()
  return <Navigate to={token && role ? dashboardPathFor(role) : '/login'} replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route
        path="/student"
        element={<ProtectedRoute allowedRoles={['student']}><PortalShell /></ProtectedRoute>}
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<StudentDashboard />} />
        <Route path="attendance" element={<StudentAttendance />} />
        <Route path="profile" element={<StudentProfile />} />
        <Route path="courses" element={<StudentCourses />} />
        <Route path="timetable" element={<StudentTimetable />} />
        <Route path="results" element={<StudentResults />} />
        <Route path="announcements" element={<StudentAnnouncements />} />
        <Route path="hostel" element={<StudentHostel />} />
        <Route path="complaints" element={<StudentComplaints />} />
        <Route path="assistant" element={<StudentAssistant />} />
        <Route path="*" element={<Navigate to="/student/dashboard" replace />} />
      </Route>
      <Route
        path="/faculty"
        element={<ProtectedRoute allowedRoles={['faculty']}><PortalShell /></ProtectedRoute>}
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<FacultyDashboard />} />
        <Route path="courses" element={<FacultyCourses />} />
        <Route path="attendance" element={<FacultyMarkAttendance />} />
        <Route path="marks" element={<FacultyMarks />} />
        <Route path="announcements" element={<FacultyAnnouncements />} />
        <Route path="timetable" element={<FacultyTimetable />} />
        <Route path="insights" element={<FacultyInsights />} />
        <Route path="assistant" element={<FacultyAssistant />} />
        <Route path="*" element={<Navigate to="/faculty/dashboard" replace />} />
      </Route>
      <Route
        path="/hostel"
        element={<ProtectedRoute allowedRoles={['hostel_admin']}><PortalShell /></ProtectedRoute>}
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<HostelDashboard />} />
        <Route path="applications" element={<HostelApplications />} />
        <Route path="rooms" element={<HostelRooms />} />
        <Route path="allocation" element={<HostelAllocation />} />
        <Route path="complaints" element={<HostelComplaints />} />
        <Route path="announcements" element={<HostelAnnouncements />} />
        <Route path="*" element={<Navigate to="/hostel/dashboard" replace />} />
      </Route>
      <Route
        path="/no-portal"
        element={<ProtectedRoute allowedRoles={['system_admin']}><NoPortal /></ProtectedRoute>}
      />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}


