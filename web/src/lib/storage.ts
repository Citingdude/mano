/** Reads JSON from localStorage; null when it's missing, broken or refused by `parse` */
export function read<T>(key: string, parse: (data: unknown) => T | null): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? parse(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

/** For `read`: any array (what's in it is trusted, the app wrote it) */
export function arrayOf<T>(data: unknown): T[] | null {
  return Array.isArray(data) ? (data as T[]) : null
}
