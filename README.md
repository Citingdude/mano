# Mano

Our shared calendar: a quick month overview with work shifts and plans.

Prototype: frontend only (Vue 3, TypeScript, Tailwind v4, PWA). Data is stored
in the browser's localStorage, so it lives on the device that entered it.

## Develop

```sh
npm install
npm run dev
```

`npm run build` makes the production build, `npm run lint` checks the code.

## Deploy (Cloudflare)

Static build served by Cloudflare Workers (config in `wrangler.jsonc`).

```sh
pnpm exec wrangler login   # once
pnpm run deploy            # builds, then uploads dist/
```

Wrangler prints the URL (`https://mano.<your-subdomain>.workers.dev`).

## Install on iPhone

Open the deployed URL in Safari → Share → **Add to Home Screen**. The installed
app has its own storage, separate from Safari: move data across with Export/Import.

## Icons

The PNG icons in `public/` are generated from `public/icon.svg`. After changing
the SVG, run `pnpm generate-icons`.
