export interface Person {
  id: string
  name: string
  initial: string
  color: string
  fg: string
}

export const PEOPLE: Person[] = [
  { id: 'glenn', name: 'Glenn', initial: 'G', color: '#93c5fd', fg: '#1e3a8a' },
  { id: 'lieselotte', name: 'Lieselotte', initial: 'L', color: '#f9a8d4', fg: '#831843' },
]

export function personById(id: string | undefined): Person | undefined {
  return id ? PEOPLE.find((p) => p.id === id) : undefined
}
