import createClient from 'openapi-fetch'
import type { components, paths } from './schema'

/**
 * Typed API client: paths, parameters, request bodies and responses are all checked against
 * the generated schema. Regenerate it with `pnpm generate:types` after changing the server.
 *
 * Paths already start with /api, so no base URL: the frontend and API share one origin (the
 * Vite proxy in development, Caddy in production).
 */
export const api = createClient<paths>()

/** Shorthand for a schema type, e.g. `Schema<'HealthResponse'>` */
export type Schema<Name extends keyof components['schemas']> = components['schemas'][Name]
