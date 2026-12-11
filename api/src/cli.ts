/**
 * The admin commands: adding users and changing passwords from the terminal.
 *
 * These sit outside the domains because they combine them: changing a password (`users`)
 * also logs out every device (`auth`).
 */
import { createInterface } from 'node:readline'

import { endAllSessions } from './auth/session.ts'
import {
  MIN_PASSWORD_CHARS,
  addUser,
  hashPassword,
  isValidId,
  setPasswordHash,
} from './users/users.ts'

/** A mistake the person at the terminal can fix; printed without a stack trace */
export class CliError extends Error {}

export async function addUserCommand(id: string, name: string) {
  if (!isValidId(id)) {
    throw new CliError('the login name may only contain a-z, 0-9 and -')
  }
  const hash = await hashPassword(await askNewPassword())

  try {
    addUser(id, name, hash)
  } catch (error) {
    throw new CliError(`could not add ${id}, does the user already exist?`, { cause: error })
  }
  console.log(`Added ${name} (${id})`)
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
  if ([...password].length < MIN_PASSWORD_CHARS) {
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
