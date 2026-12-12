import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { checkTasks, planHash, specCriteria } from './blue-check.mjs';

const SCRIPT = fileURLToPath(new URL('./blue-check.mjs', import.meta.url));

const SPEC = '## Success Criteria\n- AC1 logo shows\n- AC2 no logo, no gap\n- AC3 PDF matches\n';

function task(id, overrides = {}) {
  return {
    id,
    title: `task ${id}`,
    workstream: 'backend',
    dependsOn: [],
    files: [`libs/x/${id}.ts`],
    criteria: ['AC1', 'AC2', 'AC3'],
    verify: ['pnpm nx test x'],
    ...overrides,
  };
}

describe('specCriteria', () => {
  it('returns each criterion once, in numeric order', () => {
    assert.deepEqual(specCriteria('AC10 then AC2, AC1 and AC2 again'), ['AC1', 'AC2', 'AC10']);
  });
});

describe('checkTasks', () => {
  it('groups independent tasks into waves', () => {
    const doc = {
      tasks: [
        task('T1', { criteria: ['AC1'] }),
        task('T2', { criteria: ['AC2'] }),
        task('T3', { criteria: ['AC3'], dependsOn: ['T1', 'T2'] }),
      ],
    };
    const { errors, waves } = checkTasks(doc, SPEC);

    assert.deepEqual(errors, []);
    assert.deepEqual(waves, [['T1', 'T2'], ['T3']]);
  });

  it('reports a criterion no task covers', () => {
    const { errors } = checkTasks({ tasks: [task('T1', { criteria: ['AC1', 'AC2'] })] }, SPEC);

    assert.deepEqual(errors, ['AC3 is not covered by any task']);
  });

  it('reports a criterion the spec does not define', () => {
    const { errors } = checkTasks({ tasks: [task('T1', { criteria: ['AC1', 'AC2', 'AC3', 'AC9'] })] }, SPEC);

    assert.deepEqual(errors, ["tasks reference AC9, which spec.md doesn't define"]);
  });

  it('reports a dependency cycle', () => {
    const doc = { tasks: [task('T1'), task('T2', { dependsOn: ['T3'] }), task('T3', { dependsOn: ['T2'] })] };
    const { errors, waves } = checkTasks(doc, SPEC);

    assert.deepEqual(errors, ['dependency cycle among T2, T3']);
    assert.deepEqual(waves, []);
  });

  it('reports a task that depends on itself as a cycle', () => {
    const { errors } = checkTasks({ tasks: [task('T1', { dependsOn: ['T1'] })] }, SPEC);

    assert.deepEqual(errors, ['dependency cycle among T1']);
  });

  it('reports a cycle alongside other errors', () => {
    const doc = { tasks: [task('T1', { verify: [], dependsOn: ['T2'] }), task('T2', { dependsOn: ['T1'] })] };
    const { errors } = checkTasks(doc, SPEC);

    assert.deepEqual(errors, ['T1: no verify command', 'dependency cycle among T1, T2']);
  });

  it('reports an unknown dependency', () => {
    const { errors } = checkTasks({ tasks: [task('T1', { dependsOn: ['T9'] })] }, SPEC);

    assert.deepEqual(errors, ['T1: depends on unknown task T9']);
  });

  it('reports missing fields and duplicate ids', () => {
    const doc = { tasks: [task('T1'), task('T1', { verify: [], workstream: 'ops' })] };
    const { errors } = checkTasks(doc, SPEC);

    assert.ok(errors.includes('duplicate task id T1'));
    assert.ok(errors.includes('T1: no verify command'));
    assert.ok(errors.some((line) => line.startsWith('T1: workstream must be one of')));
  });

  it('lets a prose-only task skip the verify command, but not a task with code', () => {
    const prose = task('T1', { files: ['docs/runbook.md', '.claude/skills/x/SKILL.md'], verify: [] });

    assert.deepEqual(checkTasks({ tasks: [prose] }, SPEC).errors, []);
    assert.deepEqual(checkTasks({ tasks: [task('T1', { files: ['docs/a.md', 'libs/x.ts'], verify: [] })] }, SPEC).errors, [
      'T1: no verify command',
    ]);
  });

  it('warns about a task touching more than five files', () => {
    const files = ['a', 'b', 'c', 'd', 'e', 'f'].map((name) => `libs/x/${name}.ts`);
    const { errors, warnings } = checkTasks({ tasks: [task('T1', { files })] }, SPEC);

    assert.deepEqual(errors, []);
    assert.deepEqual(warnings, ['T1: 6 files, consider splitting']);
  });

  it('fails when the spec has no numbered criteria', () => {
    const { errors } = checkTasks({ tasks: [task('T1', { criteria: [] })] }, 'no criteria here');

    assert.ok(errors.includes('spec.md has no numbered acceptance criteria (AC1, AC2, …)'));
  });
});

describe('planHash', () => {
  const tasks = JSON.stringify({ tasks: [task('T1')] });

  it('is the same for the same three files', () => {
    assert.equal(planHash(SPEC, 'plan', tasks), planHash(SPEC, 'plan', tasks));
  });

  it('changes when any byte of the spec, plan or task graph changes', () => {
    const hash = planHash(SPEC, 'plan', tasks);

    assert.notEqual(planHash(`${SPEC}- AC4 new\n`, 'plan', tasks), hash);
    assert.notEqual(planHash(SPEC, 'plan v2', tasks), hash);
    assert.notEqual(planHash(SPEC, 'plan', JSON.stringify({ tasks: [task('T1')] }, null, 2)), hash);
  });

  it('keeps the files apart, so moving text between them changes the hash', () => {
    assert.notEqual(planHash('ab', 'c', tasks), planHash('a', 'bc', tasks));
  });
});

describe('CLI', () => {
  it('prints the plan hash of a task folder for plan-hash', () => {
    const dir = mkdtempSync(join(tmpdir(), 'blue-check-'));

    try {
      const tasks = JSON.stringify({ tasks: [task('T1')] });

      writeFileSync(join(dir, 'spec.md'), SPEC);
      writeFileSync(join(dir, 'plan.md'), 'plan');
      writeFileSync(join(dir, 'tasks.json'), tasks);
      const output = execFileSync(process.execPath, [SCRIPT, 'plan-hash', dir], { encoding: 'utf8' });

      assert.equal(output.trim(), planHash(SPEC, 'plan', tasks));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('can be imported by node -e with or without a non-path argument', () => {
    for (const args of [[], ['sample-argument']]) {
      const code = `await import(${JSON.stringify(SCRIPT)}); process.stdout.write('imported');`;
      const output = execFileSync(process.execPath, ['--input-type=module', '-e', code, ...args], { encoding: 'utf8' });
      assert.equal(output, 'imported');
    }
  });
});

it('rejects empty commands and malformed task lists without planning any waves', () => {
  for (const bad of [null, task('T1', { verify: [' '] }), task('T1', { dependsOn: 'T2' }),
    task('T1', { files: [null] }), task('T1', { criteria: 'AC1' })]) {
    const { errors, waves } = checkTasks({ tasks: [bad] }, 'AC1');
    assert.ok(errors.length > 0);
    assert.deepEqual(waves, []);
  }
});

it('invalidates verification when files or the base change, without staging anything', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'blue-check-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  const run = (binary, ...args) => execFileSync(binary, args, { cwd, env, encoding: 'utf8', stdio: 'pipe' }).trim();
  const git = (...args) => run('git', '-c', 'user.name=Test', '-c', 'user.email=test@example.test',
    '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args);
  const snapshot = () => JSON.parse(run(process.execPath, SCRIPT, 'snapshot', 'main'));
  git('init', '-q', '-b', 'main');
  git('commit', '--allow-empty', '-m', 'base');
  git('switch', '-c', 'task');
  const start = snapshot();
  writeFileSync(join(cwd, 'untracked.txt'), 'new');
  const changed = snapshot();
  assert.notEqual(changed.tree, start.tree);
  assert.equal(git('diff', '--cached', '--name-only'), '');
  git('add', 'untracked.txt');
  git('commit', '-m', 'task');
  assert.deepEqual(snapshot(), changed);
  git('branch', '-f', 'main', 'HEAD');
  const moved = snapshot();
  assert.equal(moved.tree, changed.tree);
  assert.notEqual(moved.baseSha, changed.baseSha);
  assert.notEqual(moved.mergeBase, changed.mergeBase);
  assert.throws(() => run(process.execPath, SCRIPT, 'snapshot', 'missing'), { status: 2 });
});
