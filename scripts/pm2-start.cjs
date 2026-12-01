// Idempotent `npm run pm2:start`: only launches apps that are not already
// online, so re-running it never restarts a healthy dev stack.
const { execFileSync, spawnSync } = require('child_process');
const config = require('../ecosystem.config.cjs');

const names = config.apps.map((app) => app.name);

let list = [];
try {
  list = JSON.parse(execFileSync('pm2', ['jlist'], { encoding: 'utf8', shell: true }));
} catch {
  list = [];
}

const state = new Map(list.map((app) => [app.name, app]));
const pending = names.filter((name) => {
  const app = state.get(name);
  return !app || app.pm2_env?.status !== 'online';
});

if (pending.length === 0) {
  console.log(`[pm2-start] Already running: ${names.join(', ')}`);
  process.exit(0);
}

console.log(`[pm2-start] Starting: ${pending.join(', ')}`);
const result = spawnSync(
  'pm2',
  ['start', 'ecosystem.config.cjs', '--only', pending.join(',')],
  { stdio: 'inherit', shell: true }
);
process.exit(result.status ?? 1);
