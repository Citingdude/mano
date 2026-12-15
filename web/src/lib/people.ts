export interface Person {
  id: string
  name: string
  initial: string
  color: string
  fg: string
}

export const PEOPLE: Person[] = [
  { id: 'glenn', name: 'Glenn', initial: 'G', color: '#3b82f6', fg: '#ffffff' },
  { id: 'lieselotte', name: 'Lieselotte', initial: 'L', color: '#ec4899', fg: '#ffffff' },
]

/** Shared plans: the purple that blue and pink make together */
export const TOGETHER: Person = {
  id: '',
  name: 'Samen',
  initial: '♥',
  color: '#8b5cf6',
  fg: '#ffffff',
}

export function personById(id: string | undefined): Person | undefined {
  return id ? PEOPLE.find((p) => p.id === id) : undefined
}
