import {
  LayoutDashboard, User, BookOpen, CalendarDays, ClipboardCheck, GraduationCap, Megaphone,
  Building2, MessageSquareWarning, Bot, PenSquare, LineChart, FileText, BedDouble, Home,
} from 'lucide-react'

export const SIDEBAR_ICONS = {
  '/student/dashboard': LayoutDashboard,
  '/student/profile': User,
  '/student/courses': BookOpen,
  '/student/timetable': CalendarDays,
  '/student/attendance': ClipboardCheck,
  '/student/results': GraduationCap,
  '/student/announcements': Megaphone,
  '/student/hostel': Building2,
  '/student/complaints': MessageSquareWarning,
  '/student/assistant': Bot,
  '/faculty/dashboard': LayoutDashboard,
  '/faculty/courses': BookOpen,
  '/faculty/attendance': ClipboardCheck,
  '/faculty/marks': PenSquare,
  '/faculty/announcements': Megaphone,
  '/faculty/timetable': CalendarDays,
  '/faculty/insights': LineChart,
  '/faculty/assistant': Bot,
  '/hostel/dashboard': LayoutDashboard,
  '/hostel/applications': FileText,
  '/hostel/rooms': BedDouble,
  '/hostel/allocation': Home,
  '/hostel/complaints': MessageSquareWarning,
  '/hostel/announcements': Megaphone,
}

export function iconForPath(path) {
  return SIDEBAR_ICONS[path] ?? LayoutDashboard
}