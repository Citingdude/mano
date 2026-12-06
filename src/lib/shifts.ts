import type { ShiftType } from './types'

/** Full name for labels, e.g. "Papierwerk 8u – 16u06"; tells P8 from P9 and D8 from D9 */
export function shiftName(t: ShiftType): string {
  return t.hours ? `${t.label} ${t.hours}` : t.label
}
