// Holds the Vite client until the backend answers /api/health,
// so the frontend never boots against a dead API under PM2.
const http = require('http');
const { spawn } = require('child_process');

const SERVER_URL = 'http://localhost:5000/api/health';
const MAX_RETRIES = 60;
const RETRY_INTERVAL = 1000;

// SMART's Vite already owns 5173, so SORT pins its own port.
// 5174 is already accepted by the backend CORS policy (localhost origins).
const VITE_ARGS = ['node_modules/vite/bin/vite.js', '--host', '--port', '5174', '--strictPort'];

function checkServer() {
  return new Promise((resolve) => {
    http
      .get(SERVER_URL, (res) => {
        resolve(res.statusCode === 200);
      })
      .on('error', () => resolve(false));
  });
}

function startClient() {
  const child = spawn('node', VITE_ARGS, {
    stdio: 'inherit',
    cwd: __dirname + '/..',
  });
  child.on('exit', (code) => process.exit(code ?? 0));
}

async function main() {
  console.log('[wait-for-server] Waiting for backend to be ready...');

  for (let i = 0; i < MAX_RETRIES; i++) {
    if (await checkServer()) {
      console.log('[wait-for-server] Backend is ready. Starting client...');
      startClient();
      return;
    }
    await new Promise((r) => setTimeout(r, RETRY_INTERVAL));
  }

  console.error('[wait-for-server] Backend did not start in time. Starting client anyway...');
  startClient();
}

main();
