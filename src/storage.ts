import { preview } from './dates.ts'

/** Saved data can be stale or broken, so anything that fails its check is replaced. */
export function load<T>(key: string, fallback: T, isValid: (value: unknown) => value is T): T {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    return isValid(value) ? value : fallback
  } catch {
    return fallback
  }
}

export function save(key: string, value: unknown) {
  if (preview) return
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage is full or blocked: the app still works until the tab closes.
  }
}
