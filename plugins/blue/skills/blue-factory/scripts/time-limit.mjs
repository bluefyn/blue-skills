#!/usr/bin/env node
// Runs a command with a time limit, like coreutils `timeout`, which macOS lacks. On timeout it stops the command's
// whole process group (SIGTERM, then SIGKILL 10 s later), so test runners started by pnpm stop too, and exits 124.
// BLUE starts every background command through it, so a background wait always ends and its notice always comes.
//
// Usage:
//   node time-limit.mjs <minutes> -- <command> [args…]

import { spawn } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { constants } from 'node:os';
import { pathToFileURL } from 'node:url';

const TIMED_OUT = 124;

const KILL_AFTER_MS = 10_000;

function stopGroup(pid, signal) {
  try {
    process.kill(-pid, signal);
  } catch {
    // The group is already gone.
  }
}

function runWithLimit(minutes, command) {
  return new Promise((resolveExit) => {
    const child = spawn(command[0], command.slice(1), { stdio: 'inherit', detached: true });
    let timedOut = false;
    let stopping = false;

    // The signal first, then SIGKILL for whatever still runs 10 s later.
    const stop = (signal) => {
      stopping = true;
      stopGroup(child.pid, signal);
      setTimeout(() => stopGroup(child.pid, 'SIGKILL'), KILL_AFTER_MS).unref();
    };

    const timer = setTimeout(() => {
      timedOut = true;
      process.stderr.write(`time-limit: stopped after ${minutes} min: ${command.join(' ')}\n`);
      stop('SIGTERM');
    }, minutes * 60_000);

    // TaskStop or Ctrl-C on this wrapper stops the command as well.
    process.on('SIGTERM', () => stop('SIGTERM'));
    process.on('SIGINT', () => stop('SIGINT'));

    child.on('error', (error) => {
      clearTimeout(timer);
      process.stderr.write(`time-limit: cannot start ${command[0]}: ${error.message}\n`);
      resolveExit(127);
    });

    child.on('exit', (code, signal) => {
      clearTimeout(timer);
      // This wrapper exits with the command, before the SIGKILL above, so a process in its group that ignored the
      // signal is killed now instead of outliving both.
      if (stopping) stopGroup(child.pid, 'SIGKILL');
      if (timedOut) resolveExit(TIMED_OUT);
      else resolveExit(code ?? 128 + (constants.signals[signal] ?? 0));
    });
  });
}

async function main(args) {
  const separator = args.indexOf('--');
  const minutes = Number(args[0]);
  const command = args.slice(separator + 1);

  if (separator !== 1 || !(minutes > 0) || command.length === 0) {
    process.stderr.write('usage: time-limit.mjs <minutes> -- <command> [args…]\n');

    return 2;
  }

  return runWithLimit(minutes, command);
}

// Real paths, as in code-review-guard.mjs: through a symlink the command would otherwise exit 0 without running.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  process.exitCode = await main(process.argv.slice(2));
}
