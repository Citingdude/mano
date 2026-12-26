/**
 * Mano backend: the API behind the shared calendar and tasks.
 *
 * `pnpm dev` starts the server. Other commands (run from api/):
 * - `node src/main.ts add-user glenn --name Glenn` adds a user (asks for the password)
 * - `node src/main.ts add-person noor --name Noor` adds a person plans can be for
 * - `node src/main.ts set-password glenn` changes a password
 * - `node src/main.ts openapi` prints the OpenAPI spec (the frontend's
 *   `pnpm generate:types` uses that)
 */
import { serve } from '@hono/node-server'
import { parseArgs } from 'node:util'

import { app, openapiSpec } from './app.ts'
import { CliError, addPersonCommand, addUserCommand, setPasswordCommand } from './cli.ts'
import { db } from './shared/db.ts'
import { startReminders } from './tasks/reminders.ts'
import { ConfigError, ensureInitialUser } from './users/initial-user.ts'

const HELP = `Mano backend

Usage: node src/main.ts [command]

Commands:
  serve                       Start the HTTP server (the default)
  openapi                     Print the OpenAPI spec as JSON to stdout
  add-user <id> --name <name> [--person <person>]
                              Add a login; asks for their password. <id> is the login
                              name, lowercase (e.g. glenn); <name> the display name.
                              --person links it to who they are in the calendar.
  add-person <id> --name <name> [--color <#rrggbb>] [--user <login>]
                              Add someone plans can be for (e.g. a child, who needn't
                              log in). <id> is lowercase (e.g. noor). Without --color one
                              is picked. --user links an existing login to them.
  set-password <id>           Change a user's password; asks for the new one

Environment:
  MANO_ADDR          Where to listen (default 127.0.0.1:3000)
  MANO_DATABASE_URL  The SQLite file (default mano.db)
  MANO_ADMIN_USERNAME, MANO_ADMIN_PASSWORD, MANO_ADMIN_NAME
                     The first user, created when the server starts and there are no
                     users yet; ignored once there are. MANO_ADMIN_NAME is optional.
  MANO_PUSH_SUBJECT  Contact address given to push services with every notification:
                     mailto:you@example.com or https://... (default a placeholder)

\`pnpm dev\` and \`pnpm start\` also read these from api/.env when it exists.`

async function startServer() {
  // Only listen on localhost by default: on the server, Caddy sits in front and handles HTTPS.
  const addr = process.env.MANO_ADDR ?? '127.0.0.1:3000'
  const match = /^(.+):(\d+)$/.exec(addr)
  if (!match) throw new CliError(`MANO_ADDR must look like 127.0.0.1:3000, not ${addr}`)
  const [, hostname, port] = match as unknown as [string, string, string]

  // Open the database now, so a broken one stops the server from starting
  db()

  switch (await ensureInitialUser()) {
    case 'created':
      console.info(
        `created the first user, ${process.env.MANO_ADMIN_USERNAME?.trim().toLowerCase()}`,
      )
      break
    case 'not-configured':
      console.warn(
        'there are no users yet: set MANO_ADMIN_USERNAME and MANO_ADMIN_PASSWORD, or run add-user',
      )
      break
  }

  const server = serve({ fetch: app.fetch, hostname, port: Number(port) }, () => {
    console.info(`listening on http://${addr} (docs at http://${addr}/api/docs)`)
    startReminders()
  })
  server.on('error', (error) => {
    console.error(`could not listen on ${addr}, is something else using it?`)
    console.error(error)
    process.exit(1)
  })
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      name: { type: 'string' },
      person: { type: 'string' },
      color: { type: 'string' },
      user: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  const [command = 'serve', id] = positionals

  if (values.help) {
    console.log(HELP)
    return
  }

  switch (command) {
    case 'serve':
      return startServer()
    case 'openapi':
      console.log(JSON.stringify(openapiSpec(), null, 2))
      return
    case 'add-user':
      if (!id || !values.name) {
        throw new CliError('usage: add-user <id> --name <name> [--person <person>]')
      }
      return addUserCommand(id, values.name, values.person)
    case 'add-person':
      if (!id || !values.name) {
        throw new CliError(
          'usage: add-person <id> --name <name> [--color <#rrggbb>] [--user <login>]',
        )
      }
      return addPersonCommand(id, values.name, values.color, values.user)
    case 'set-password':
      if (!id) throw new CliError('usage: set-password <id>')
      return setPasswordCommand(id)
    default:
      throw new CliError(`unknown command ${command}; see --help`)
  }
}

main().catch((error: unknown) => {
  if (error instanceof CliError || error instanceof ConfigError) {
    console.error(`error: ${error.message}`)
  } else {
    console.error(error)
  }
  process.exit(1)
})
