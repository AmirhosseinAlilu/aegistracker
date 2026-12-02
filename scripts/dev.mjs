import { spawn } from 'node:child_process';
import path from 'node:path';

const rootDir = import.meta.dirname ? path.resolve(import.meta.dirname, '..') : process.cwd();
const backendDir = path.join(rootDir, 'bugtracker-backend');

const children = [];

function startService(name, command, args, cwd) {
  const proc = spawn(command, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  proc.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`[${name}] exited with code ${code}`);
    }
    shutdown(code ?? 0);
  });
  children.push(proc);
  return proc;
}

let shuttingDown = false;
function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill('SIGTERM');
    }
  }
  process.exit(exitCode);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

console.log('Starting AegisTracker Backend (http://127.0.0.1:8000) and Frontend (http://localhost:3000)...');
startService('API', 'php', ['artisan', 'serve', '--host=127.0.0.1', '--port=8000'], backendDir);
startService('WEB', 'npx', ['vite', '--port=3000', '--host=0.0.0.0'], rootDir);
