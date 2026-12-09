import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./time-limit.mjs', import.meta.url));

const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });

// Whether a process ends within two seconds. A killed process nobody has reaped yet is a zombie, which `kill -0`
// still finds, so a zombie counts as ended.
function ended(pid) {
  const deadline = Date.now() + 2000;

  while (Date.now() < deadline) {
    const state = spawnSync('ps', ['-o', 'stat=', '-p', String(pid)], { encoding: 'utf8' }).stdout.trim();
    if (state === '' || state.startsWith('Z')) return true;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
  }

  return false;
}

describe('time-limit', () => {
  it("passes the command's exit code through when it finishes in time", () => {
    assert.equal(run('1', '--', 'sh', '-c', 'exit 3').status, 3);
    assert.equal(run('1', '--', 'true').status, 0);
  });

  it('stops the command and its children at the limit and exits 124', () => {
    const started = Date.now();
    // The shell starts a child sleep, as pnpm starts a test runner: the whole group has to stop.
    const result = run('0.005', '--', 'sh', '-c', 'sleep 30 & wait');

    assert.equal(result.status, 124);
    assert.match(result.stderr, /stopped after 0.005 min/);
    assert.ok(Date.now() - started < 10_000, 'it should not wait for the sleep');
  });

  it('kills a process in the group that ignores SIGTERM once the command has stopped', () => {
    const started = Date.now();
    // The outer shell stops on SIGTERM; the inner one and its sleep ignore it, as a stuck test worker might. The
    // inner shell prints its id only once the trap is set, so a limit that fires too early leaves no id and fails the
    // test. It then writes to /dev/null, so this call returns when the wrapper exits, not when the sleep ends.
    const result = run('0.005', '--', 'sh', '-c', `sh -c 'trap "" TERM; echo $$; exec >/dev/null 2>&1; sleep 30' & wait`);
    const survivor = Number(result.stdout.trim());

    // ps finds no process 0, so without this check an empty output would pass as ended.
    assert.ok(Number.isInteger(survivor) && survivor > 0, `expected the inner shell's id, got "${result.stdout}"`);

    const gone = ended(survivor);

    if (!gone) process.kill(survivor, 'SIGKILL');

    assert.equal(result.status, 124);
    assert.ok(Date.now() - started < 10_000, 'it should not wait for the sleep');
    assert.ok(gone, `process ${survivor} still runs after the wrapper exited`);
  });

  it('exits 2 with usage on bad arguments and 127 when the command is missing', () => {
    assert.equal(run('soon', '--', 'true').status, 2);
    assert.equal(run('1', 'true').status, 2);
    assert.equal(run('1', '--', 'no-such-command-xyz').status, 127);
  });
});
