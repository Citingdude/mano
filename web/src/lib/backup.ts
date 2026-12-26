import { dateKey } from './date'
import { parsePersisted } from '@/stores/calendar'
import type { Persisted } from './sync'

/** Shares the data as a JSON file (phone share sheet), or downloads it. */
export async function exportBackup(data: Persisted) {
  const name = `mano-${dateKey(new Date())}.json`
  const file = new File([JSON.stringify(data, null, 2)], name, { type: 'application/json' })

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Mano' })
      return
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return
      // Sharing failed: fall back to a download
    }
  }

  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

export async function readBackup(file: File): Promise<Persisted | null> {
  try {
    return parsePersisted(JSON.parse(await file.text()))
  } catch {
    return null
  }
}
