// Derives a display name and initials from the email stored by AuthContext.
export function displayNameFromEmail(email) {
  const local = String(email ?? '').split('@')[0]
  const words = local
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
  return words.length > 0 ? words.join(' ') : 'User'
}

export function initialsFromName(name) {
  const words = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (words.length === 0) return 'U'
  const letters = words.length === 1 ? [words[0].charAt(0)] : [words[0].charAt(0), words[words.length - 1].charAt(0)]
  return letters.join('').toUpperCase().slice(0, 2) || 'U'
}