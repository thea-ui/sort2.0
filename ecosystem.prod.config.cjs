/**
 * PM2 production process model for SORTv2.
 *
 * Kept separate from `ecosystem.config.cjs` (the dev stack) so the two do not
 * fight over ports or app names:
 *   sort-api     — built API on :5001, schedulers off.
 *   sort-worker  — cron/interval owner (sync, bin reset, ATLAS, branding).
 *
 * Commands:
 *   npm --prefix server run build
 *   pm2 start ecosystem.prod.config.cjs
 *   pm2 save
 *
 * On this machine the production API is supervised by the Windows Scheduled
 * Task "SORTv2 Production API (5001)" instead; this file is the portable
 * equivalent for deployments that use PM2 on both sides.
 */
module.exports = {
  apps: [
    {
      name: 'sort-api',
      cwd: './server',
      script: 'dist/index.js',
      instances: 1,
      exec_mode: 'fork',
      node_args: '--max-old-space-size=384',
      max_memory_restart: '512M',
      autorestart: true,
      restart_delay: 2000,
      kill_timeout: 10000,
      env: {
        NODE_ENV: 'production',
        PORT: '5001',
        SERVE_FRONTEND: 'true',
        RUN_SCHEDULERS: 'false',
      },
    },
    {
      name: 'sort-worker',
      cwd: './server',
      script: 'dist/worker.js',
      instances: 1,
      exec_mode: 'fork',
      node_args: '--max-old-space-size=256',
      max_memory_restart: '384M',
      autorestart: true,
      restart_delay: 5000,
      kill_timeout: 30000,
      env: {
        NODE_ENV: 'production',
        RUN_SCHEDULERS: 'true',
      },
    },
  ],
};
