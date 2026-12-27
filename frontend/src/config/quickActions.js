import { BookOpen, ClipboardCheck, GraduationCap, Megaphone, Bot, PenSquare, FileText, BedDouble, MessageSquareWarning } from 'lucide-react'

export const QUICK_ACTIONS = {
  student: [
    { label: 'View courses', path: '/student/courses', icon: BookOpen },
    { label: 'Check attendance', path: '/student/attendance', icon: ClipboardCheck },
    { label: 'See results', path: '/student/results', icon: GraduationCap },
    { label: 'Ask the assistant', path: '/student/assistant', icon: Bot },
  ],
  faculty: [
    { label: 'Mark attendance', path: '/faculty/attendance', icon: ClipboardCheck },
    { label: 'Enter marks', path: '/faculty/marks', icon: PenSquare },
    { label: 'Post announcement', path: '/faculty/announcements', icon: Megaphone },
    { label: 'Ask the assistant', path: '/faculty/assistant', icon: Bot },
  ],
  hostel_admin: [
    { label: 'Review applications', path: '/hostel/applications', icon: FileText },
    { label: 'Manage rooms', path: '/hostel/rooms', icon: BedDouble },
    { label: 'Open complaints', path: '/hostel/complaints', icon: MessageSquareWarning },
    { label: 'Post announcement', path: '/hostel/announcements', icon: Megaphone },
  ],
}

export function quickActionsFor(role) {
  return QUICK_ACTIONS[role] ?? []
}