// Single source of truth for every tone threshold and word list.
export const ATTENDANCE_THRESHOLDS = { danger: 75, warning: 85 } // < danger => danger, < warning => warning
export const SCORE_THRESHOLDS = { danger: 50, warning: 70 }
export const OCCUPANCY_THRESHOLDS = { danger: 95, warning: 85 } // >= danger => danger, >= warning => warning

export const GRADE_TONES = { A: 'success', B: 'success', C: 'warning', D: 'danger', F: 'danger' }

// Keys are lowercase with spaces (underscores and hyphens are normalised before lookup).
export const STATUS_TONES = {
  approved: 'success',
  resolved: 'success',
  completed: 'success',
  present: 'success',
  paid: 'success',
  normal: 'success',
  pending: 'warning',
  open: 'warning',
  'in progress': 'warning',
  submitted: 'warning',
  late: 'warning',
  leave: 'warning',
  'needs attention': 'warning',
  rejected: 'danger',
  overdue: 'danger',
  absent: 'danger',
  failed: 'danger',
  cancelled: 'danger',
  'at risk': 'danger',
  // Hostel bed statuses: free beds are good, taken beds need watching, out-of-service beds are a problem.
  available: 'success',
  occupied: 'warning',
  unavailable: 'danger',
  info: 'info',
  new: 'info',
  announcement: 'info',
}

const LEVEL = { success: 'Good', warning: 'Fair', danger: 'Low' }
const OCCUPANCY_LEVEL = { success: 'Normal', warning: 'High', danger: 'Full' }

export const TONE_LABELS = {
  attendance: LEVEL,
  score: LEVEL,
  grade: LEVEL,
  status: LEVEL,
  occupancy: OCCUPANCY_LEVEL,
}
// Days after which an unresolved hostel item is shown with a danger Overdue badge.
export const OVERDUE_DAYS = { complaint: 7, application: 7 }

// Priority words (complaints, tasks). Lowercase keys.
export const PRIORITY_TONES = { high: 'danger', medium: 'warning', low: 'success' }
// "Classes you can still miss": <= danger => danger, <= warning => warning, otherwise success.
export const MISSABLE_THRESHOLDS = { danger: 0, warning: 2 }
export const MISSABLE_LABELS = { danger: 'None left', warning: 'Few left', success: 'Safe' }
