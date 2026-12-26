# Mano

Our shared app, in parts:

- **Kalender**: a quick month overview with work shifts and plans
- **Taken**: things to do, for one of us or both, with reminders as notifications

## Layout

- `web/`: the frontend (Vue 3, TypeScript, Tailwind v4, PWA)
- `api/`: the backend (TypeScript, Hono, SQLite). Node runs the `.ts` files directly,
  so there is no build step.

The root is a pnpm workspace with scripts that run both.

## Develop

Needs Node (22.18+) and pnpm.

```sh
pnpm install
pnpm dev               # Vite on http://localhost:5173 and the API on :3000
```

Vite sends `/api` requests to the API server. The API docs are at
http://localhost:3000/api/docs.

- `pnpm build`: production build of the frontend, and a type check of the API
- `pnpm test`: the API tests, and those of the app's date logic
- `pnpm lint`: checks the frontend code
- `pnpm generate:types`: after changing the API, regenerates `api/openapi.json` and the
  TypeScript types in `web/src/api/schema.d.ts`

### Users

There is no sign-up. For the first user, set `MANO_ADMIN_USERNAME`, `MANO_ADMIN_PASSWORD`
and optionally `MANO_ADMIN_NAME`, in the environment or in `api/.env` (see
`api/.env.example`). The server creates that user when it starts and there are no users
yet; once there are, the variables are ignored.

Add more users and change passwords from `api/` (each asks for the password):

```sh
node src/main.ts add-user glenn --name Glenn --person glenn
node src/main.ts set-password glenn   # also logs out all their devices
```

### Reminders

A task's reminder is sent as a notification (Web Push) to the devices of whoever the task is
for: the login linked to that person, or everyone when it's shared or for someone without a
login. Each device turns notifications on for itself, under Account or when setting a
reminder; an iPhone only allows it for the app on the home screen.

The API checks for due reminders every 15 seconds ([reminders.ts](api/src/tasks/reminders.ts)).
It makes its own keys on first use and keeps them in the database. Set `MANO_PUSH_SUBJECT` in
`api/.env` to a contact address (`mailto:` or the app's `https://` address): push services get
it with every notification.

There is no service worker in development, so to try notifications locally, run the
production build: `pnpm --filter web build`, then `pnpm --filter web preview`, with
`pnpm dev:server` beside it.

### Adding a part

A route with `meta: { tabs: true }` ([router](web/src/router/index.ts)), a tab in
[TabBar.vue](web/src/components/TabBar.vue), and a store that registers with the
[sync store](web/src/stores/sync.ts), which gives it offline use and sending changes later.
[tasks.ts](web/src/stores/tasks.ts) is a small example. On the API side: a folder like
`api/src/tasks/` and its routes in `app.ts`.

### People

Users are who can log in; **people** are who a plan can be for (shown with their colour in
the app). They're separate: a child is a person without a login, and a login needn't be a
person. `--person` above links a login to who they are in the calendar.

```sh
node src/main.ts add-person noor --name Noor                  # picks a colour
node src/main.ts add-person glenn --name Glenn --color '#3b82f6' --user glenn
```

The database is `api/mano.db` (or `MANO_DATABASE_URL`); the server listens on
`127.0.0.1:3000` (or `MANO_ADDR`).

## Deploy

Every push to `main` (a merged PR) deploys automatically
([.github/workflows/deploy.yml](.github/workflows/deploy.yml)): it runs the tests, builds
the web app, then over SSH updates the checkout on the server, installs and restarts the
API with pm2 ([scripts/deploy-server.sh](scripts/deploy-server.sh)), and copies
`web/dist/` to `/var/www/mano`. nginx serves that folder and passes `/api/` to the API, so
both share one domain. The Actions tab also has a **Run workflow** button.

### One-time setup

On the server (as the user that runs pm2 and owns `/var/www/mano`):

- The repo checked out in `~/mano`, with `api/.env` filled in (see `api/.env.example`;
  put `MANO_DATABASE_URL` outside the checkout).
- A deploy key that may log in:
  `ssh-keygen -t ed25519 -f mano-deploy -N "" -C mano-deploy`, then add
  `mano-deploy.pub` to `~/.ssh/authorized_keys`.

In GitHub, Settings → Secrets and variables → Actions:

| Secret | Value |
|---|---|
| `DEPLOY_SSH_KEY` | contents of the private key `mano-deploy` |
| `DEPLOY_KNOWN_HOSTS` | output of `ssh-keyscan <server>` |
| `DEPLOY_HOST` | server hostname or IP |
| `DEPLOY_USER` | the SSH user, e.g. `glenn` |

Optional variables (defaults in brackets): `DEPLOY_PORT` (22), `DEPLOY_APP_DIR`
(`~/mano`), `DEPLOY_WEB_DIR` (`/var/www/mano`).

The deploy resets the server checkout to the deployed commit: change files there only
through git. `api/.env` and the database are not in git, so they stay.

## Install on iPhone

Open the deployed URL in Safari → Share → **Add to Home Screen**. The installed
app has its own storage, separate from Safari: move data across with Export/Import.

## Icons

The PNG icons in `web/public/` are generated from `web/public/icon.svg`. After
changing the SVG, run `pnpm generate-icons` in `web/`.
