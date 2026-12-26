/** The rules that plans and tasks share: their id, their title and who they're for. */
import { AppError } from './errors.ts'

const MAX_TITLE_CHARS = 200

/** Ids made by the app: letters, digits, - and _ */
export function checkItemId(id: string) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    throw AppError.badRequest(`not a valid id: ${id}`)
  }
}

/** The title, trimmed; throws when there's nothing left or it's too long */
export function validatedTitle(input: string): string {
  const title = input.trim()
  if (title === '') {
    throw AppError.badRequest('the title is empty')
  }
  // Count characters, not UTF-16 code units, so an emoji counts as one
  if ([...title].length > MAX_TITLE_CHARS) {
    throw AppError.badRequest(`the title is longer than ${MAX_TITLE_CHARS} characters`)
  }
  return title
}

/** `people` are the ids an item may belong to (from `personIds`); none means shared */
export function checkPerson(personId: string | undefined, people: Set<string>) {
  if (personId !== undefined && !people.has(personId)) {
    throw AppError.badRequest(`there is no person ${personId}`)
  }
}
