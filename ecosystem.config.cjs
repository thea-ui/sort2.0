/**
 * PM2 dev-stack process model for SORTv2.
 *
 * Prefixed names (`sort-*`) let this share one PM2 daemon with SMART, which
 * owns the bare `server` / `client` apps. Ports are isolated too:
 *   SORT  -> API :5000, Vite :5174
 *   SMART -> API :5003, Vite :5173
 *
 * The production API on :5001 (Tailscale Funnel target) is NOT part of this
 * list; it is supervised by the Windows Scheduled Task
 * "SORTv2 Production API (5001)". See ecosystem.prod.config.cjs for the
 * portable PM2 equivalent.
 *
 * Start:  npm run pm2:start
 * Stop:   npm run pm2:stop
 * Logs:   npm run pm2:logs
 */
module.exports = {
  apps: [
    {
      name: 'sort-server',
      cwd: './server',
      script: './node_modules/tsx/dist/cli.mjs',
      args: 'watch src/index.ts',
      autorestart: true,
      max_restarts: 10,
      watch: false,
      env: {
        PORT: '5000',
      },
    },
    {
      name: 'sort-client',
      cwd: '.',
      script: './scripts/wait-for-server.cjs',
      autorestart: true,
      watch: false,
    },
  ],
};
