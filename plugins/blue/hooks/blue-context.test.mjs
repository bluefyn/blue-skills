import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, describe, it } from 'node:test';

import { contextLine } from './blue-context.mjs';

const script = fileURLToPath(new URL('./blue-context.mjs', import.meta.url));
const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'blue-context-')));

after(() => rmSync(scratch, { recursive: true, force: true }));

// Run under a git hook, GIT_DIR would point git at the real repo, so the environment drops it.
const env = { ...process.env };

delete env.GIT_DIR;
delete env.GIT_INDEX_FILE;
delete env.GIT_WORK_TREE;
let repos = 0;

function repo({ branch = 'chore/x', state } = {}) {
  const dir = join(scratch, `repo-${repos++}`);

  mkdirSync(join(dir, 'libs/a'), { recursive: true });
  execFileSync('git', ['init', '-q', '-b', branch], { cwd: dir, env, stdio: 'pipe' });

  if (state) {
    mkdirSync(join(dir, '.blue/task-x'), { recursive: true });
    writeFileSync(join(dir, '.blue/task-x/state.json'), JSON.stringify({ key: 'task-x', branch, ...state }));
  }

  return dir;
}

const inCode = {
  phase: 'code',
  status: 'in_progress',
  checkpoint: { phase: 'code', step: 'T3', note: 'red test written, implementation next' },
};

describe('blue-context', () => {
  it('names the task, phase, checkpoint, next step and the state.json path for a branch with a BLUE task', async () => {
    const dir = repo({ state: inCode });
    const line = await contextLine(dir);

    assert.match(line, /BLUE task task-x/);
    assert.match(line, /phase code/);
    assert.match(line, /T3/);
    assert.match(line, /red test written, implementation next/);
    assert.match(line, /Next: \S/);
    assert.ok(line.includes(join(dir, '.blue/task-x/state.json')));
    assert.ok(line.includes(join('skills', 'blue-code', 'SKILL.md')));
    assert.equal(line.split('\n').length, 1);
  });

  it('works from a subfolder of the checkout', async () => {
    const dir = repo({ state: inCode });

    assert.match(await contextLine(join(dir, 'libs/a')), /BLUE task task-x/);
  });

  it('prints nothing for a branch without a task', async () => {
    assert.equal(await contextLine(repo()), '');
    assert.equal(await contextLine(repo({ branch: 'other', state: { ...inCode, branch: 'feat/elsewhere' } })), '');
  });

  it('prints nothing once the task is done', async () => {
    assert.equal(await contextLine(repo({ state: { ...inCode, phase: 'done' } })), '');
  });
});

describe('blue-context: CLI', () => {
  const run = (input, extraEnv = {}, path = script) =>
    spawnSync(process.execPath, [path], { input, encoding: 'utf8', env: { ...env, ...extraEnv } });

  it('prints the line for SessionStart hook JSON', async () => {
    const dir = repo({ state: inCode });
    const out = run(JSON.stringify({ hook_event_name: 'SessionStart', source: 'compact', cwd: dir }));

    assert.equal(out.status, 0);
    assert.match(out.stdout, /BLUE task task-x/);
  });

  it('prints nothing and exits 0 on malformed stdin', async () => {
    const bad = run('{nope');

    assert.deepEqual([bad.status, bad.stdout], [0, '']);
  });

  it('needs no git on PATH: it reads HEAD itself', async () => {
    const dir = repo({ state: inCode });
    const out = run(JSON.stringify({ cwd: dir }), { PATH: '/nonexistent' });

    assert.equal(out.status, 0);
    assert.match(out.stdout, /BLUE task task-x/);
  });

  it('runs when the hooks folder is reached through a symlink', async () => {
    const link = join(scratch, `hooks-link-${repos++}`);

    symlinkSync(dirname(script), link);
    const dir = repo({ state: inCode });
    const out = run(JSON.stringify({ cwd: dir }), {}, join(link, 'blue-context.mjs'));

    assert.match(out.stdout, /BLUE task task-x/);
  });

  it('emits Antigravity injectSteps protojson on SessionStart and {} when there is no task', async () => {
    const withTask = repo({ state: inCode });
    const out = run(JSON.stringify({ hookEventName: 'SessionStart', workspacePaths: [withTask] }));

    assert.equal(out.status, 0);
    const parsed = JSON.parse(out.stdout);
    assert.equal(parsed.injectSteps.length, 1);
    assert.match(parsed.injectSteps[0].systemMessage.systemMessage, /BLUE task task-x/);

    const withoutTask = repo();
    const empty = run(JSON.stringify({ hookEventName: 'SessionStart', workspacePaths: [withoutTask] }));
    assert.equal(empty.status, 0);
    assert.deepEqual(JSON.parse(empty.stdout), {});
  });
});
