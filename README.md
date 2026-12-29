# Mano

Our shared calendar: a quick month overview with work shifts and plans.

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

There are two copies of Mano on the server:

| | Staging | Production |
|---|---|---|
| Address | https://staging.mano.vibefusion.be | https://mano.vibefusion.be |
| Checkout | `~/mano-staging` | `~/mano` |
| Web files | `/var/www/mano-staging` | `/var/www/mano` |
| pm2 process | `mano-api-staging` | `mano-api` |

Every push to `main` (a merged PR) runs [deploy.yml](.github/workflows/deploy.yml):

1. Test the API and build the web app.
2. Deploy to staging.
3. Wait for approval: open the run in the Actions tab → **Review deployments** →
   `production` → **Approve and deploy**.
4. Deploy the same commit to production.

If several runs are waiting, approve the newest and reject the others: approving an older
one afterwards puts that older version back in production.

To try a branch on staging before merging it: Actions → Deploy → **Run workflow** → pick the
branch. Only `main` can continue to production.

Each deploy ([deploy-to.yml](.github/workflows/deploy-to.yml)) updates the checkout on the
server over SSH, installs and restarts the API with pm2
([scripts/deploy-server.sh](scripts/deploy-server.sh)), and copies the web build. nginx
serves that and passes `/api/` to the API, so both share one domain.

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
(`~/mano`), `DEPLOY_WEB_DIR` (`/var/www/mano`), `DEPLOY_STAGING_APP_DIR`
(`~/mano-staging`), `DEPLOY_STAGING_WEB_DIR` (`/var/www/mano-staging`).

In GitHub, Settings → Environments → `production`: tick **Required reviewers** and add
yourself. **Without this, production deploys right after staging, without asking.**

The deploy resets the server checkouts to the deployed commit: change files there only
through git. `api/.env` and the databases are not in git, so they stay.

### One-time setup of staging

Do this before the first deploy with staging: production waits for staging to succeed.

1. DNS: an A record for `staging.mano.vibefusion.be` to the same address as
   `mano.vibefusion.be`.

2. On the server, as the same user as above, the checkout and folders:

   ```sh
   git clone https://github.com/Citingdude/mano.git ~/mano-staging
   mkdir -p ~/mano-staging-data
   sudo mkdir -p /var/www/mano-staging
   sudo chown "$USER": /var/www/mano-staging
   ```

3. Create `~/mano-staging/api/.env`. Check that the port is free first
   (`ss -ltn | grep 3001` prints nothing), and don't reuse production's password. The
   database path must be absolute:

   ```sh
   MANO_ADDR=127.0.0.1:3001
   MANO_DATABASE_URL=/home/<user>/mano-staging-data/mano.db
   MANO_ADMIN_USERNAME=glenn
   MANO_ADMIN_PASSWORD=<a new password>
   MANO_ADMIN_NAME=Glenn
   ```

4. nginx: create `/etc/nginx/sites-available/mano-staging`. Compare it with production's
   file, and copy any extra settings from there:

   ```nginx
   server {
     listen 80;
     server_name staging.mano.vibefusion.be;
     root /var/www/mano-staging;

     # Keep staging out of search engines
     add_header X-Robots-Tag "noindex" always;
     # Always check for a new version; without this, updates can arrive late
     add_header Cache-Control "no-cache";

     location / {
       try_files $uri $uri/ /index.html;
     }

     location /api/ {
       proxy_pass http://127.0.0.1:3001;
       proxy_set_header Host $host;
       proxy_set_header X-Real-IP $remote_addr;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
     }
   }
   ```

   Switch it on, then get a certificate (once the DNS record works; this assumes certbot):

   ```sh
   sudo ln -s /etc/nginx/sites-available/mano-staging /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   sudo certbot --nginx -d staging.mano.vibefusion.be
   ```

## Install on iPhone

Open the deployed URL in Safari → Share → **Add to Home Screen**. The installed
app has its own storage, separate from Safari: move data across with Export/Import.

## Icons

The PNG icons in `web/public/` are generated from `web/public/icon.svg`. After
changing the SVG, run `pnpm generate-icons` in `web/`.
