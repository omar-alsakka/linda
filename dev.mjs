import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const node = process.execPath;
const children = [
  spawn(node, ['server.mjs'], { cwd: root, stdio: 'inherit', env: process.env }),
  spawn(node, ['node_modules/@angular/cli/bin/ng.js', 'serve'], { cwd: root, stdio: 'inherit', env: process.env })
];

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) if (child.exitCode === null) child.kill();
  process.exitCode = code;
}

for (const child of children) {
  child.on('error', error => {
    console.error('Unable to start development service:', error);
    stop(1);
  });
  child.on('exit', code => {
    if (!stopping) stop(code || 0);
  });
}

process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
