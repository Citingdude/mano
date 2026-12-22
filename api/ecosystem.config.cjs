/**
 * pm2 config for running the API on the server. From api/:
 *
 *   pm2 start ecosystem.config.cjs     first time (then `pm2 save`)
 *   pm2 restart mano-api               after a deploy
 *   pm2 logs mano-api
 *
 * Settings (port, database path, first user) come from api/.env; see .env.example.
 * .cjs because package.json says "type": "module" and pm2 loads this file with require().
 */
module.exports = {
  apps: [
    {
      // Staging runs next to production under its own name (scripts/deploy-server.sh sets it)
      name: process.env.MANO_PM2_NAME || 'mano-api',
      cwd: __dirname,
      script: 'src/main.ts',
      // Node runs the .ts directly; say so, or pm2 picks an interpreter from the extension.
      // MANO_NODE picks a specific Node binary (scripts/deploy-server.sh sets it), so the API
      // can run on a newer Node than pm2 and the other apps.
      interpreter: process.env.MANO_NODE || 'node',
      node_args: '--env-file-if-exists=.env',
      // One process: SQLite has a single writer, and sessions live in that database
      exec_mode: 'fork',
      instances: 1,
      env: {
        // Anything but "development" keeps the session cookie Secure (HTTPS only)
        NODE_ENV: 'production',
      },
      // If it crashes on start (bad .env, port taken), back off instead of restarting in a tight loop
      exp_backoff_restart_delay: 1000,
      time: true,
    },
  ],
}
