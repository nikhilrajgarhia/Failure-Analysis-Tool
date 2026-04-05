import { spawn } from 'node:child_process';

const commands = [
  {
    name: 'frontend',
    command: 'npm.cmd',
    args: ['run', 'dev:frontend'],
  },
  {
    name: 'backend',
    command: 'npm.cmd',
    args: ['run', 'dev:backend'],
  },
];

const children = [];
let isShuttingDown = false;

function shutdown(code = 0) {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;

  for (const child of children) {
    if (!child.killed) {
      child.kill();
    }
  }

  process.exit(code);
}

for (const entry of commands) {
  const child = spawn(entry.command, entry.args, {
    stdio: 'inherit',
    shell: true,
  });

  children.push(child);

  child.on('exit', (code) => {
    if (!isShuttingDown && code !== 0) {
      console.error(`${entry.name} exited with code ${code ?? 1}`);
      shutdown(code ?? 1);
    }
  });
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
