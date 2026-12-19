import type { Schema } from '@/api/client'

/** A person as the app shows them: from the API (`/api/people`), plus what the avatar needs */
export interface Person {
  id: string
  name: string
  initial: string
  color: string
  /** Text on `color`: white, or near-black on light colours */
  fg: string
}

/** Shared plans: the purple that blue and pink make together */
export const TOGETHER: Person = {
  id: '',
  name: 'Samen',
  initial: '♥',
  color: '#8b5cf6',
  fg: '#ffffff',
}

/** Whether white text is readable on `hex` (#rrggbb), by its relative luminance */
function wantsWhiteText(hex: string): boolean {
  const channel = (i: number) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
  // Where white and near-black give the same contrast
  return luminance < 0.4
}

export function toPerson(p: Schema<'Person'>): Person {
  return {
    ...p,
    // The first character, also when it's an emoji or accented letter
    initial: ([...p.name.trim()][0] ?? '?').toUpperCase(),
    fg: /^#[0-9a-f]{6}$/i.test(p.color) && !wantsWhiteText(p.color) ? '#111827' : '#ffffff',
  }
}
