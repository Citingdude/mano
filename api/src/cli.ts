/**
 * The admin commands: adding users and people, and changing passwords, from the terminal.
 *
 * These sit outside the domains because they combine them: changing a password (`users`)
 * also logs out every device (`auth`), and a user can be linked to a person (`people`).
 */
import { createInterface } from 'node:readline'

import { endAllSessions } from './auth/session.ts'
import { addPerson, isValidColor, isValidPersonId, listPeople, personIds } from './people/people.ts'
import {
  MIN_PASSWORD_CHARS,
  addUser,
  hashPassword,
  isLongEnough,
  isValidId,
  setPasswordHash,
  setUserPerson,
} from './users/users.ts'

/** A mistake the person at the terminal can fix; printed without a stack trace */
export class CliError extends Error {}

/** Adds a login; `personId` links it to who they are in the calendar */
export async function addUserCommand(id: string, name: string, personId?: string) {
  if (!isValidId(id)) {
    throw new CliError('the login name may only contain a-z, 0-9 and -')
  }
  if (personId !== undefined && !personIds().has(personId)) {
    throw new CliError(`there is no person ${personId}; add them first with add-person`)
  }
  const hash = await hashPassword(await askNewPassword())

  try {
    addUser(id, name, hash)
  } catch (error) {
    throw new CliError(`could not add ${id}, does the user already exist?`, { cause: error })
  }
  if (personId !== undefined) setUserPerson(id, personId)
  console.log(`Added ${name} (${id})${personId ? `, who is ${personId} in the calendar` : ''}`)
}

/** Colours for new people when none is given: none of them is the purple of shared plans */
const PERSON_COLORS = ['#f59e0b', '#10b981', '#06b6d4', '#f97316', '#84cc16', '#a855f7']

/**
 * Adds a person to the calendar, someone plans can be for (e.g. a child). `userId` links
 * an existing login to them.
 */
export function addPersonCommand(id: string, name: string, color?: string, userId?: string) {
  if (!isValidPersonId(id)) {
    throw new CliError('the person id may only contain a-z, 0-9 and - (at most 32)')
  }
  if (color !== undefined && !isValidColor(color)) {
    throw new CliError(`the colour must look like #3b82f6, not ${color}`)
  }
  // Without a colour: the first one nobody has yet
  const used = new Set(listPeople().map((p) => p.color))
  const chosen = color ?? PERSON_COLORS.find((c) => !used.has(c)) ?? PERSON_COLORS[0]!

  try {
    addPerson(id, name, chosen)
  } catch (error) {
    throw new CliError(`could not add ${id}, does the person already exist?`, { cause: error })
  }
  if (userId !== undefined && !setUserPerson(userId, id)) {
    throw new CliError(`added ${name} (${id}), but there is no user ${userId} to link`)
  }
  console.log(`Added ${name} (${id}) in ${chosen}${userId ? `, linked to user ${userId}` : ''}`)
}

export async function setPasswordCommand(id: string) {
  const hash = await hashPassword(await askNewPassword())
  if (!setPasswordHash(id, hash)) {
    throw new CliError(`there is no user ${id}`)
  }

  // A new password should log out every device that knew the old one
  endAllSessions(id)
  console.log(`Password changed for ${id}; their devices are logged out`)
}

/** Asks for a password twice, without showing what's typed. */
async function askNewPassword(): Promise<string> {
  const password = await askHidden('Password: ')
  if (!isLongEnough(password)) {
    throw new CliError(`use at least ${MIN_PASSWORD_CHARS} characters`)
  }
  if ((await askHidden('Again: ')) !== password) {
    throw new CliError("the passwords don't match")
  }
  return password
}

/**
 * Reads one line from the terminal without echoing it. When the input isn't a terminal
 * (piped in by a script), it reads the next line as is.
 */
function askHidden(question: string): Promise<string> {
  const { stdin, stdout } = process
  stdout.write(question)
  if (!stdin.isTTY) return nextPipedLine()

  return new Promise((resolve, reject) => {
    let value = ''
    const finish = () => {
      stdin.off('data', onData)
      stdin.setRawMode(false)
      stdin.pause()
      stdout.write('\n')
    }
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          finish()
          return resolve(value)
        }
        if (char === '\u0003') {
          // Ctrl+C
          finish()
          return reject(new CliError('cancelled'))
        }
        if (char === '\u007f' || char === '\b') {
          value = [...value].slice(0, -1).join('')
        } else {
          value += char
        }
      }
    }
    stdin.setRawMode(true)
    stdin.setEncoding('utf8')
    stdin.resume()
    stdin.on('data', onData)
  })
}

let pipedLines: AsyncIterator<string> | undefined

async function nextPipedLine(): Promise<string> {
  // One reader for all questions, so lines it has read ahead aren't lost
  pipedLines ??= createInterface({ input: process.stdin })[Symbol.asyncIterator]()
  const line = await pipedLines.next()
  if (line.done) throw new CliError('no more input')
  return line.value
}
