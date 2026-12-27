// Storage helpers that never throw (private mode, quota, disabled storage).

export function defaultStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

export function readString(key, storage = defaultStorage()) {
  try {
    if (!storage) return null
    const value = storage.getItem(key)
    return typeof value === 'string' ? value : null
  } catch {
    return null
  }
}

export function writeString(key, value, storage = defaultStorage()) {
  try {
    if (!storage) return false
    storage.setItem(key, String(value))
    return true
  } catch {
    return false
  }
}

// Only the exact strings 'true' and 'false' are valid; anything else reads as false.
export function readBoolean(key, storage = defaultStorage()) {
  return readString(key, storage) === 'true'
}

export function writeBoolean(key, value, storage = defaultStorage()) {
  return writeString(key, value ? 'true' : 'false', storage)
}
