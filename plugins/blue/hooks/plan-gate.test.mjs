import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, describe, it } from 'node:test';

import { planHashOf } from '../skills/blue-factory/scripts/blue-check.mjs';
import { decideEdit } from './plan-gate.mjs';

const script = fileURLToPath(new URL('./plan-gate.mjs', import.meta.url));
const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'plan-gate-')));

after(() => rmSync(scratch, { recursive: true, force: true }));

// A git repo on `branch`, holding one BLUE task whose state the test sets. A hook's GIT_DIR would point
// git at the real repo, so the environment drops it.
const env = { ...process.env };

delete env.GIT_DIR;
delete env.GIT_INDEX_FILE;
delete env.GIT_WORK_TREE;
let repos = 0;

function repo({ branch = 'feat/x', state } = {}) {
  const dir = join(scratch, `repo-${repos++}`);

  mkdirSync(dir);
  const git = (...args) => execFileSync('git', args, { cwd: dir, env, stdio: 'pipe' });

  git('init', '-q', '-b', branch);
  mkdirSync(join(dir, 'libs/a'), { recursive: true });
  writeFileSync(join(dir, 'libs/a/code.ts'), 'export const a = 1;\n');

  if (state) {
    const task = join(dir, '.blue/task-x');

    mkdirSync(task, { recursive: true });
    writeFileSync(join(task, 'spec.md'), '# spec\n- AC1 a\n');
    writeFileSync(join(task, 'plan.md'), '# plan\n');
    writeFileSync(join(task, 'tasks.json'), '{"key":"task-x","tasks":[]}\n');
    const resolved = typeof state === 'function' ? state(planHashOf(task)) : state;

    writeFileSync(join(task, 'state.json'), JSON.stringify({ key: 'task-x', branch, ...resolved }));
  }

  return dir;
}

const decisionOf = async (path) => (await decideEdit(path))?.decision ?? 'allow';

describe('plan-gate: BLUE plan gate', () => {
  it('allows any file on a branch with no BLUE task', async () => {
    assert.equal(await decisionOf(join(repo(), 'libs/a/code.ts')), 'allow');
  });

  it('allows a file outside any git repo', async () => {
    assert.equal(await decisionOf(join(scratch, 'loose.ts')), 'allow');
  });

  it('denies a code file while the plan waits for approval, naming the task', async () => {
    const dir = repo({ state: { phase: 'plan', approvals: { plan: { status: 'pending', pendingHash: 'abc' } } } });
    const result = await decideEdit(join(dir, 'libs/a/code.ts'));

    assert.equal(result.decision, 'deny');
    assert.match(result.reason, /task-x/);
    assert.match(result.reason, /approv/);
  });

  it('denies a code file in phase start with no approvals at all', async () => {
    const dir = repo({ state: { phase: 'start' } });

    assert.equal(await decisionOf(join(dir, 'libs/a/code.ts')), 'deny');
  });

  it('allows files under .blue/ while the plan waits for approval', async () => {
    const dir = repo({ state: { phase: 'plan', approvals: { plan: { status: 'pending' } } } });

    assert.equal(await decisionOf(join(dir, '.blue/task-x/spec.md')), 'allow');
    assert.equal(await decisionOf(join(dir, '.blue/task-x/evidence/new.log')), 'allow');
  });

  it('only gates the task whose branch is checked out', async () => {
    const dir = repo({ branch: 'feat/y', state: { branch: 'feat/other', phase: 'plan' } });

    assert.equal(await decisionOf(join(dir, 'libs/a/code.ts')), 'allow');
  });

  it('allows a code file in phase code when the plan hash matches the approval', async () => {
    const dir = repo({ state: (hash) => ({ phase: 'code', approvals: { plan: { status: 'approved', hash } } }) });

    assert.equal(await decisionOf(join(dir, 'libs/a/code.ts')), 'allow');
  });

  it('allows an auto approval with a matching hash', async () => {
    const dir = repo({ state: (hash) => ({ phase: 'code', approvals: { plan: { status: 'auto', hash } } }) });

    assert.equal(await decisionOf(join(dir, 'libs/a/code.ts')), 'allow');
  });

  it('denies a code file in phase code when the spec changed after approval, naming both hashes', async () => {
    const dir = repo({ state: (hash) => ({ phase: 'code', approvals: { plan: { status: 'approved', hash } } }) });

    writeFileSync(join(dir, '.blue/task-x/spec.md'), '# spec\n- AC1 a\n- AC2 b\n');
    const result = await decideEdit(join(dir, 'libs/a/code.ts'));

    assert.equal(result.decision, 'deny');
    const approved = JSON.parse(execFileSync('cat', [join(dir, '.blue/task-x/state.json')], { encoding: 'utf8' }))
      .approvals.plan.hash;

    assert.ok(result.reason.includes(approved));
    assert.ok(result.reason.includes(planHashOf(join(dir, '.blue/task-x'))));
  });

  it('allows phases ship and done, and adopted tasks', async () => {
    for (const state of [{ phase: 'ship' }, { phase: 'done' }, { phase: 'code', adopted: true }]) {
      assert.equal(await decisionOf(join(repo({ state }), 'libs/a/code.ts')), 'allow', JSON.stringify(state));
    }
  });

  it('handles a Write to a file and folder that do not exist yet', async () => {
    const dir = repo({ state: { phase: 'plan', approvals: { plan: { status: 'pending' } } } });

    assert.equal(await decisionOf(join(dir, 'libs/new/deep/file.ts')), 'deny');
  });

  it('fails open when state.json is malformed', async () => {
    const dir = repo({ state: { phase: 'plan' } });

    writeFileSync(join(dir, '.blue/task-x/state.json'), '{broken');
    assert.equal(await decisionOf(join(dir, 'libs/a/code.ts')), 'allow');
  });
});

describe('plan-gate: CLI', () => {
  const run = (input, extraEnv = {}) =>
    spawnSync(process.execPath, [script], { input, encoding: 'utf8', env: { ...env, ...extraEnv } });

  it('prints a deny decision for a code file while the plan waits for approval', async () => {
    const dir = repo({ state: { phase: 'plan' } });
    const input = JSON.stringify({ tool_name: 'Edit', tool_input: { file_path: join(dir, 'libs/a/code.ts') } });
    const out = run(input);

    assert.equal(out.status, 0);
    const parsed = JSON.parse(out.stdout);

    assert.equal(parsed.hookSpecificOutput.hookEventName, 'PreToolUse');
    assert.equal(parsed.hookSpecificOutput.permissionDecision, 'deny');
  });

  it('resolves a relative file_path against cwd', async () => {
    const dir = repo({ state: { phase: 'plan' } });
    const out = run(JSON.stringify({ cwd: dir, tool_name: 'Write', tool_input: { file_path: 'libs/a/code.ts' } }));

    assert.equal(JSON.parse(out.stdout).hookSpecificOutput.permissionDecision, 'deny');
  });

  it('checks every Codex patch path including move destinations, ignoring patch content', () => {
    const cwd = repo({ state: { phase: 'plan' } });
    const patch = (...lines) => run(JSON.stringify({
      cwd, tool_name: 'apply_patch',
      tool_input: { command: ['*** Begin Patch', ...lines, '*** End Patch'].join('\n') },
    })).stdout;
    const spec = '*** Update File: .blue/task-x/spec.md';
    assert.equal(patch(spec, '@@', '+*** Delete File: libs/a/code.ts'), '');
    for (const header of ['Add File: libs/new file.ts', 'Update File: libs/a/code.ts',
      'Delete File: libs/a/code.ts', 'Move to: libs/a/code.ts']) {
      const output = patch(spec, '*** ' + header);
      assert.equal(JSON.parse(output).hookSpecificOutput.permissionDecision, 'deny', header);
    }
  });

  it('prints nothing for an ordinary file', async () => {
    const input = JSON.stringify({ tool_name: 'Edit', tool_input: { file_path: join(repo(), 'libs/a/code.ts') } });

    assert.equal(run(input).stdout, '');
  });

  it('fails open on malformed stdin', async () => {
    const out = run('{nope');

    assert.deepEqual([out.status, out.stdout], [0, '']);
  });

  it('needs no git on PATH: it reads HEAD itself', async () => {
    const dir = repo({ state: { phase: 'plan' } });
    const input = JSON.stringify({ tool_name: 'Edit', tool_input: { file_path: join(dir, 'libs/a/code.ts') } });
    const out = run(input, { PATH: '/nonexistent' });

    assert.equal(out.status, 0);
    assert.equal(JSON.parse(out.stdout).hookSpecificOutput.permissionDecision, 'deny');
  });
});

describe('plan-gate: linked worktrees and detached HEAD', () => {
  const git = (cwd, ...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, env, stdio: 'pipe' });

  it('gates the task in a linked worktree, whose .git is a file', async () => {
    const main = repo({ branch: 'main' });

    git(main, 'add', '.');
    git(main, 'commit', '-q', '-m', 'init');
    const tree = join(scratch, `tree-${repos++}`);

    git(main, 'worktree', 'add', '-q', '-b', 'feat/wt', tree);
    mkdirSync(join(tree, '.blue/task-wt'), { recursive: true });
    writeFileSync(join(tree, '.blue/task-wt/state.json'), JSON.stringify({ key: 'task-wt', branch: 'feat/wt', phase: 'plan' }));

    assert.equal(await decisionOf(join(tree, 'libs/a/code.ts')), 'deny');
    assert.equal(await decisionOf(join(main, 'libs/a/code.ts')), 'allow');
  });

  it('allows everything on a detached HEAD', async () => {
    const dir = repo({ state: { phase: 'plan' } });

    git(dir, 'add', '.');
    git(dir, 'commit', '-q', '-m', 'init');
    git(dir, 'checkout', '-q', '--detach');

    assert.equal(await decisionOf(join(dir, 'libs/a/code.ts')), 'allow');
  });

  it('skips a broken state.json without dropping the gate for the other tasks', async () => {
    const dir = repo({ state: { phase: 'plan' } });

    mkdirSync(join(dir, '.blue/broken'));
    writeFileSync(join(dir, '.blue/broken/state.json'), '{broken');

    assert.equal(await decisionOf(join(dir, 'libs/a/code.ts')), 'deny');
  });
});

describe('plan-gate: spec review regressions', () => {
  it('lets an autonomous run keep editing after it changes the spec (it re-records auto at the code gate)', async () => {
    const dir = repo({
      state: (hash) => ({ phase: 'code', run: { autonomous: true }, approvals: { plan: { status: 'auto', hash } } }),
    });

    writeFileSync(join(dir, '.blue/task-x/spec.md'), '# spec\n- AC1 a, corrected by the doubt pass\n');
    assert.equal(await decisionOf(join(dir, 'libs/a/code.ts')), 'allow');
  });

  it('allows conflict resolution while a merge is in progress during planning (blue-plan step 0)', async () => {
    const dir = repo({ state: { phase: 'plan', approvals: { plan: { status: 'pending' } } } });

    writeFileSync(join(dir, '.git/MERGE_HEAD'), '0000000000000000000000000000000000000000\n');
    assert.equal(await decisionOf(join(dir, 'libs/a/code.ts')), 'allow');
  });

  it('allows conflict resolution during a rebase', async () => {
    const dir = repo({ state: { phase: 'plan', approvals: { plan: { status: 'pending' } } } });

    mkdirSync(join(dir, '.git/rebase-merge'));
    assert.equal(await decisionOf(join(dir, 'libs/a/code.ts')), 'allow');
  });
});

describe('plan-gate: code review regressions', () => {
  it('picks the live task over a done one on a reused branch name, whatever the folder order', async () => {
    const dir = repo({ state: { phase: 'plan', approvals: { plan: { status: 'pending' } }, updatedAt: '2026-11-01' } });

    mkdirSync(join(dir, '.blue/a-old'));
    writeFileSync(
      join(dir, '.blue/a-old/state.json'),
      JSON.stringify({ key: 'a-old', branch: 'feat/x', phase: 'done', updatedAt: '2026-11-09' }),
    );
    assert.equal(await decisionOf(join(dir, 'libs/a/code.ts')), 'deny');
  });

  it('picks the most recently updated of two live tasks', async () => {
    const dir = repo({ state: { phase: 'plan', approvals: { plan: { status: 'pending' } }, updatedAt: '2026-10-01' } });

    mkdirSync(join(dir, '.blue/b-new'));
    writeFileSync(
      join(dir, '.blue/b-new/state.json'),
      JSON.stringify({ key: 'b-new', branch: 'feat/x', phase: 'ship', updatedAt: '2026-11-09' }),
    );
    assert.equal(await decisionOf(join(dir, 'libs/a/code.ts')), 'allow');
  });

  it('checks the hash when the approval is recorded before the phase moves to code', async () => {
    const dir = repo({ state: (hash) => ({ phase: 'plan', approvals: { plan: { status: 'approved', hash } } }) });

    writeFileSync(join(dir, '.blue/task-x/tasks.json'), '{"key":"task-x","tasks":[{"id":"T9"}]}\n');
    assert.equal(await decisionOf(join(dir, 'libs/a/code.ts')), 'deny');
  });

  it('treats a deleted spec.md as a changed plan', async () => {
    const dir = repo({ state: (hash) => ({ phase: 'code', approvals: { plan: { status: 'approved', hash } } }) });

    rmSync(join(dir, '.blue/task-x/spec.md'));
    const result = await decideEdit(join(dir, 'libs/a/code.ts'));

    assert.equal(result.decision, 'deny');
    assert.match(result.reason, /unreadable/);
  });

  it('gates NotebookEdit through notebook_path', async () => {
    const dir = repo({ state: { phase: 'plan' } });
    const input = JSON.stringify({ tool_name: 'NotebookEdit', tool_input: { notebook_path: join(dir, 'libs/a/n.ipynb') } });
    const out = spawnSync(process.execPath, [script], { input, encoding: 'utf8', env });

    assert.equal(JSON.parse(out.stdout).hookSpecificOutput.permissionDecision, 'deny');
  });
});

describe('plan-gate: Antigravity protocol', () => {
  const run = (input) => spawnSync(process.execPath, [script], { input, encoding: 'utf8', env });

  it('emits strict Antigravity deny JSON for edit_file with PascalCase Path while unapproved', async () => {
    const dir = repo({ state: { phase: 'plan' } });
    const out = run(
      JSON.stringify({
        hookEventName: 'PreToolUse',
        cwd: dir,
        workspacePaths: [dir],
        toolCall: { id: 't1', name: 'edit_file', args: { Path: join(dir, 'libs/a/code.ts') } },
      }),
    );

    assert.equal(out.status, 0);
    const parsed = JSON.parse(out.stdout);
    assert.equal(parsed.decision, 'deny');
    assert.match(parsed.reason, /task-x/);
    assert.equal('hookSpecificOutput' in parsed, false);
  });

  it('resolves relative Path against workspacePaths[0] when cwd is omitted', async () => {
    const dir = repo({ state: { phase: 'plan' } });
    const out = run(
      JSON.stringify({
        hookEventName: 'PreToolUse',
        workspacePaths: [dir],
        toolCall: { id: 't2', name: 'write_file', args: { Path: 'libs/a/new.ts' } },
      }),
    );

    assert.equal(out.status, 0);
    assert.equal(JSON.parse(out.stdout).decision, 'deny');
  });

  it('emits explicit Antigravity allow JSON for ungated files and missing paths', async () => {
    const dir = repo();
    const ok = run(
      JSON.stringify({
        hookEventName: 'PreToolUse',
        workspacePaths: [dir],
        toolCall: { id: 't3', name: 'edit_file', args: { Path: join(dir, 'libs/a/code.ts') } },
      }),
    );
    const noPath = run(
      JSON.stringify({
        hookEventName: 'PreToolUse',
        workspacePaths: [dir],
        toolCall: { id: 't4', name: 'edit_file', args: {} },
      }),
    );

    assert.deepEqual(JSON.parse(ok.stdout), { decision: 'allow' });
    assert.deepEqual(JSON.parse(noPath.stdout), { decision: 'allow' });
  });
});
