# Mano

Our shared calendar: a quick month overview with work shifts and plans.

## Layout

- `web/`: the frontend (Vue 3, TypeScript, Tailwind v4, PWA)
- `server/`: the backend (Rust, Axum). Work in progress: the frontend still stores its
  data in the browser's localStorage, so it lives on the device that entered it.

The root is a pnpm workspace with scripts that run both.

## Develop

Needs Node, pnpm and Rust (`rustup`).

```sh
pnpm install
pnpm dev               # Vite on http://localhost:5173 and the API on :3000
```

Vite sends `/api` requests to the Rust server. The API docs are at
http://localhost:3000/api/docs.

- `pnpm build`: production builds of both
- `pnpm lint`: checks the frontend code
- `pnpm generate:types`: after changing the API, regenerates `server/openapi.json` and the
  TypeScript types in `web/src/api/schema.d.ts`

## Deploy (Cloudflare)

For now the frontend is a static build served by Cloudflare Workers (config in
`web/wrangler.jsonc`). This will move to our own server along with the backend.

```sh
cd web
pnpm exec wrangler login   # once
pnpm run deploy            # builds, then uploads dist/
```

Wrangler prints the URL (`https://mano.<your-subdomain>.workers.dev`).

## Install on iPhone

Open the deployed URL in Safari → Share → **Add to Home Screen**. The installed
app has its own storage, separate from Safari: move data across with Export/Import.

## Icons

The PNG icons in `web/public/` are generated from `web/public/icon.svg`. After
changing the SVG, run `pnpm generate-icons` in `web/`.
