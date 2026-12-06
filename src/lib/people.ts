export interface Person {
  id: string
  name: string
  initial: string
  /** Dark enough for ≥4.5:1 contrast on white and on every shift background */
  color: string
}

export const PEOPLE: Person[] = [
  { id: 'glenn', name: 'Glenn', initial: 'G', color: '#1e3a8a' },
  { id: 'lieselotte', name: 'Lieselotte', initial: 'L', color: '#881337' },
]

export function personById(id: string | undefined): Person | undefined {
  return id ? PEOPLE.find((p) => p.id === id) : undefined
}
