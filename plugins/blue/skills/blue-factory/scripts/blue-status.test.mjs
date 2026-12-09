import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { planHashOf } from './blue-check.mjs';
import {
  BlueStatusError,
  loadTasks,
  nextStep,
  renderDetail,
  renderLanes,
  renderList,
  resolveTarget,
  skillsSummary,
  status,
  worktreePaths,
} from './blue-status.mjs';

// Times render in local time; pin the zone so the expected text holds on any machine.
process.env.TZ = 'UTC';

const SCRIPT = fileURLToPath(new URL('./blue-status.mjs', import.meta.url));

const ROOT = mkdtempSync(join(tmpdir(), 'blue-status-'));

// A hook's GIT_DIR or GIT_INDEX_FILE would point the temporary repositories at the real one, and the
// terminal's COLUMNS would cut --line.
const ENV = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_') && name !== 'COLUMNS'),
);

after(() => rmSync(ROOT, { recursive: true, force: true }));

let folders = 0;

// A folder standing in for one worktree.
function tree() {
  folders += 1;
  const dir = join(ROOT, `tree-${folders}`);

  mkdirSync(dir);

  return dir;
}

// Writes .blue/<key>/state.json (an object, or raw text for a broken file) and any other files given.
function writeTask(treeDir, key, state = {}, files = {}) {
  const dir = join(treeDir, '.blue', key);

  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'state.json'), typeof state === 'string' ? state : JSON.stringify({ key, ...state }));

  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(dir, name), typeof content === 'string' ? content : JSON.stringify(content));
  }

  return dir;
}

// Stands in for git and GitHub. git answers the worktrees and the current branch, then asks moreGit;
// gh is unreachable unless a test passes one. gitCalls and ghCalls record every call.
function stubIo({ trees, branch = 'main', cwd = trees[0], stdin = '', columns = 0, moreGit = () => undefined, gh }) {
  const answers = {
    'worktree list --porcelain': trees.map((dir) => `worktree ${dir}\nHEAD 0123abc\nbranch refs/heads/x`).join('\n\n'),
    'branch --show-current': branch,
  };
  const gitCalls = [];
  const ghCalls = [];

  return {
    cwd,
    columns,
    gitCalls,
    ghCalls,
    stdin: () => stdin,
    git: (args, dir = cwd) => {
      gitCalls.push({ args: args.join(' '), dir });
      const answer = answers[args.join(' ')] ?? moreGit(args);
      if (answer === undefined) throw new BlueStatusError(`unexpected git ${args.join(' ')}`);

      return answer;
    },
    gh: (query) => {
      ghCalls.push(query);
      if (!gh) throw new BlueStatusError('no GitHub in this test');

      return gh(query);
    },
  };
}

// A real repository on <branch>, for the tests that run the script as a process.
function gitRepo(branch) {
  const dir = tree();

  execFileSync('git', ['init', '--quiet', '--initial-branch', branch, dir], { env: ENV });

  return dir;
}

function runScript(args, cwd, input = '', script = SCRIPT, env = ENV) {
  return execFileSync(process.execPath, [script, ...args], { cwd, env, encoding: 'utf8', stdio: 'pipe', input });
}

describe('worktreePaths', () => {
  it('reads every worktree path from git worktree list --porcelain', () => {
    const porcelain = [
      'worktree /repo\nHEAD 1111111\nbranch refs/heads/main',
      'worktree /repo/.claude/worktrees/blu-123\nHEAD 2222222\nbranch refs/heads/feat/blu-123-logo',
      'worktree /old\nHEAD 3333333\ndetached\nprunable gitdir file points to non-existent location',
    ].join('\n\n');

    assert.deepEqual(worktreePaths(porcelain), ['/repo', '/repo/.claude/worktrees/blu-123', '/old']);
  });
});

describe('loadTasks', () => {
  it('finds the tasks in the .blue/ of every worktree', () => {
    const main = tree();
    const other = tree();

    writeTask(main, 'invoice-footer-logo', { branch: 'feat/invoice-footer-logo' });
    writeTask(other, 'BLU-123', { branch: 'fix/blu-123-rounding' });
    writeFileSync(join(main, '.blue', 'config.json'), '{}');
    mkdirSync(join(main, '.blue', 'not-started'));

    const found = loadTasks([main, other, join(ROOT, 'removed-worktree')]);

    assert.deepEqual(
      found.map((task) => [task.key, task.tree]),
      [
        ['invoice-footer-logo', main],
        ['BLU-123', other],
      ],
    );
  });

  it("turns a state.json that doesn't parse into one can't-read entry and still loads the others", () => {
    const dir = tree();

    writeTask(dir, 'broken', '{"key": "broken",');
    writeTask(dir, 'fine', { branch: 'feat/fine' });

    const [broken, fine] = loadTasks([dir]);

    assert.equal(broken.key, 'broken');
    assert.match(broken.error, /^can't read state\.json: /);
    assert.equal(fine.state.branch, 'feat/fine');
  });

  it('loads a state with no tasks.json, approvals, pr, linear or verification', () => {
    const dir = tree();

    writeTask(dir, 'bare', { phase: 'plan' });

    const [task] = loadTasks([dir]);

    assert.equal(task.state.phase, 'plan');
    assert.equal(task.graph, null);
  });
});

describe('resolveTarget', () => {
  const logo = { key: 'invoice-footer-logo', tree: '/a', state: { branch: 'feat/invoice-footer-logo' } };
  const pricing = { key: 'pricing-ref', tree: '/b', state: { source: { id: 'BLU-142' }, branch: 'feat/pricing-ref' } };
  const tasks = [logo, pricing];

  it('picks the task whose branch is the current branch, whichever worktree holds it', () => {
    assert.deepEqual(resolveTarget(tasks, { branch: 'feat/pricing-ref', tree: '/a' }), { view: 'detail', task: pricing });
  });

  it('falls back to the list when no task is on the current branch', () => {
    assert.deepEqual(resolveTarget(tasks, { branch: 'main', tree: '/a' }), {
      view: 'list',
      note: 'No BLUE task on branch main.',
    });
  });

  it('matches a BLUE key, ticket id or branch, in any case', () => {
    for (const key of ['PRICING-REF', 'blu-142', 'Feat/Pricing-Ref']) {
      assert.equal(resolveTarget(tasks, { key }).task, pricing, key);
    }
  });

  it('reports a key nothing matches', () => {
    assert.deepEqual(resolveTarget(tasks, { key: 'BLU-9' }), { view: 'unknown', key: 'BLU-9' });
  });

  it("prefers the current worktree's copy when two worktrees hold the same task", () => {
    const copy = { ...pricing, tree: '/c' };

    assert.equal(resolveTarget([pricing, copy], { branch: 'feat/pricing-ref', tree: '/c' }).task, copy);
    assert.equal(resolveTarget([pricing, copy], { key: 'BLU-142', tree: '/c' }).task, copy);
  });

  it('matches #1640 to the task of GitHub issue 1640', () => {
    const issue = { key: 'gh-1640', tree: '/a', state: { branch: 'fix/gh-1640-totals' } };

    assert.equal(resolveTarget([logo, issue], { key: '#1640' }).task, issue);
  });
});

describe('skillsSummary', () => {
  it('lists skills.code when it is a list', () => {
    const state = { skills: { code: ['test-driven-development', 'atomic-design'] } };

    assert.equal(skillsSummary(state), 'test-driven-development, atomic-design');
  });

  it('counts skills.code when it is a per-task object, most used first', () => {
    const state = {
      skills: { code: { T1: ['test-driven-development'], T2: ['test-driven-development', 'frontend-design'], T3: ['unslop'] } },
    };

    assert.equal(skillsSummary(state), 'test-driven-development ×2, frontend-design, unslop');
  });

  it('is empty when the state records no skills', () => {
    assert.equal(skillsSummary({}), '');
  });
});

describe('status', () => {
  it("shows the current branch's task when there is no argument", () => {
    const main = tree();
    const other = tree();

    writeTask(main, 'invoice-footer-logo', { branch: 'feat/invoice-footer-logo' });
    writeTask(other, 'pricing-ref', { source: { id: 'BLU-142', title: 'Attach a contract' }, branch: 'feat/pricing-ref' });

    const { text, code } = status(['--offline'], stubIo({ trees: [main, other], branch: 'feat/pricing-ref', cwd: other }));

    assert.equal(code, 0);
    assert.match(text, /^BLUE · BLU-142 · Attach a contract\n/);
  });

  it('says there is no task on the branch, then lists every task', () => {
    const main = tree();

    writeTask(main, 'invoice-footer-logo', { branch: 'feat/invoice-footer-logo', phase: 'code' });

    const { text, code } = status(['--offline'], stubIo({ trees: [main], branch: 'main' }));

    assert.equal(code, 0);
    assert.ok(text.startsWith('No BLUE task on branch main.\n\nBLUE · 1 task in progress\n'), text);
  });

  it('exits 1 and names the known tasks for an unknown key', () => {
    const main = tree();

    writeTask(main, 'invoice-footer-logo', { branch: 'feat/invoice-footer-logo' });
    writeTask(main, 'pricing-ref', { source: { id: 'BLU-142' }, branch: 'feat/pricing-ref' });

    assert.deepEqual(status(['BLU-9'], stubIo({ trees: [main] })), {
      text: 'No BLUE task matches "BLU-9".\nKnown tasks: invoice-footer-logo, BLU-142',
      code: 1,
    });
  });

  it('shows a task whose state has nothing but a branch', () => {
    const main = tree();

    writeTask(main, 'bare', { branch: 'feat/bare' });

    const { text, code } = status(['--offline'], stubIo({ trees: [main], branch: 'feat/bare' }));

    assert.equal(code, 0);
    assert.match(text, /^BLUE · bare/);
  });

  it('lists and finds a task whose ticket id was saved as a number', () => {
    const main = tree();

    writeTask(main, 'gh-1640', { source: { type: 'github', id: 1640 }, branch: 'fix/gh-1640-totals', phase: 'code' });

    const list = status(['all', '--offline'], stubIo({ trees: [main] }));

    assert.equal(list.code, 0);
    assert.ok(list.text.split('\n').includes('1640'), list.text);
    assert.match(status(['1640', '--offline'], stubIo({ trees: [main] })).text, /^BLUE · 1640\n/);
  });

  it("finds the session's worktree through a symlinked folder, since git prints real paths", () => {
    const main = realpathSync(tree());
    const copy = join(main, '.claude', 'worktrees', 'copy');
    const link = join(tree(), 'link');

    mkdirSync(copy, { recursive: true });
    writeTask(main, 'pricing-ref', PRICING);
    writeTask(copy, 'pricing-ref', PRICING);
    symlinkSync(copy, link);

    const { text } = status(['--offline'], stubIo({ trees: [main, copy], branch: PRICING.branch, cwd: link }));

    assert.equal(text.split('\n')[1], 'feat/pricing-ref · .claude/worktrees/copy');
  });
});

describe('CLI', () => {
  it('prints the usage and exits 2 for an unknown flag', () => {
    assert.throws(
      () => runScript(['--bogus'], ROOT),
      (error) => error.status === 2 && error.stdout.startsWith('usage: blue-status.mjs [all | <key>] [--offline] [--line]'),
    );
  });

  it('exits 1 for an unknown key in a real repository', () => {
    const repo = gitRepo('feat/invoice-footer-logo');

    writeTask(repo, 'invoice-footer-logo', { branch: 'feat/invoice-footer-logo' });

    assert.throws(
      () => runScript(['BLU-9', '--offline'], repo),
      (error) => error.status === 1 && error.stdout === 'No BLUE task matches "BLU-9".\nKnown tasks: invoice-footer-logo\n',
    );
  });

  it('runs when called through a symlink, as a status line path can be', () => {
    const repo = gitRepo('feat/invoice-footer-logo');
    const link = join(tree(), 'blue-status.mjs');

    writeTask(repo, 'invoice-footer-logo', { branch: 'feat/invoice-footer-logo' });
    symlinkSync(SCRIPT, link);

    assert.match(runScript(['--offline'], repo, '', link), /^BLUE · invoice-footer-logo\n/);
  });

  it('runs nothing when imported from node -e, where argv[1] is unset', () => {
    const output = execFileSync(
      process.execPath,
      ['--input-type=module', '-e', `await import(${JSON.stringify(SCRIPT)}); process.stdout.write('imported');`],
      { encoding: 'utf8' },
    );

    assert.equal(output, 'imported');
  });
});

// Every file under dir with its size, modification time and content hash.
function snapshot(dir) {
  return Object.fromEntries(
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => {
        const path = join(entry.parentPath, entry.name);
        const { size, mtimeMs } = statSync(path);

        return [path, `${size} ${mtimeMs} ${createHash('sha1').update(readFileSync(path)).digest('hex')}`];
      }),
  );
}

const PROCESS_LANE = 'process  ticket   design  build   local review  GitHub review  merge  dev  staging  prod';

const LOGO = {
  source: { type: 'linear', id: 'BLU-123', title: 'Show the client logo in the invoice footer' },
  branch: 'feat/blu-123-invoice-footer-logo',
  phase: 'code',
  status: 'in_progress',
  updatedAt: '2026-10-31T09:00:00Z',
  checkpoint: { phase: 'code', step: 'T2', note: 'red test written, implementation next' },
  gates: {
    start: { status: 'pass', evidence: 'worktree off origin/main 699312c75', at: '2026-10-30T16:29:39Z' },
    plan: { status: 'pass', evidence: 'blue-check tasks clean (2/2 AC); approved', at: '2026-10-30T17:48:59.702Z' },
    code: { status: 'pending' },
    ship: { status: 'pending' },
  },
  skills: { code: ['test-driven-development'] },
  skipped: [
    { what: 'shipping-and-launch', why: 'no rollout' },
    { what: 'doubt pass', why: 'the plan is reviewed' },
  ],
};

const PRICING = {
  source: { type: 'linear', id: 'BLU-142', title: 'Attach a contract' },
  branch: 'feat/pricing-ref',
  phase: 'ship',
  status: 'in_review',
  pr: { number: 1662, labels: ['risk/critical'], reviewers: ['a-reviewer'], openedAt: '2026-10-31T13:22:40.974Z' },
};

// The detail view of one task, alone in a folder standing in for the main checkout.
function detailLines(state, files, key = 'BLU-123') {
  const main = tree();

  writeTask(main, key, state, files);

  return renderDetail(loadTasks([main])[0], { main }).split('\n');
}

describe('renderLanes', () => {
  it('marks an open PR with its number', () => {
    assert.deepEqual(renderLanes({ phase: 'ship', pr: { number: 1662 } }), [
      PROCESS_LANE,
      'BLUE     start ✓  plan ✓  code ✓  ship ✓        ▶ PR #1662     done',
      `${' '.repeat(48)}▲ you are here`,
    ]);
  });

  it('marks start, plan and ship the same way', () => {
    for (const phase of ['start', 'plan', 'ship']) {
      const [, flow, arrow] = renderLanes({ phase });

      assert.equal(arrow.indexOf('▲'), flow.indexOf(`▶ ${phase}`), phase);
    }
  });
});

describe('renderDetail', () => {
  it('shows the lanes, a row per phase, the approval, skills, tasks, next step and checkpoint', () => {
    assert.deepEqual(detailLines(LOGO), [
      'BLUE · BLU-123 · Show the client logo in the invoice footer',
      'feat/blu-123-invoice-footer-logo · main checkout',
      '',
      PROCESS_LANE,
      'BLUE     start ✓  plan ✓  ▶ code  ship          PR             done',
      `${' '.repeat(26)}▲ you are here`,
      '',
      'start   ✓  10-30 16:29  worktree off origin/main 699312c75',
      'plan    ✓  10-30 17:48  blue-check tasks clean (2/2 AC); approved',
      'code    ·',
      'ship    ·',
      '',
      'approval    not asked yet',
      'skills      test-driven-development',
      'skipped     shipping-and-launch, doubt pass',
      '',
      'tasks   no task graph yet',
      '',
      'next        /blue:code BLU-123 · at T2',
      'checkpoint  code · T2 · red test written, implementation next',
    ]);
  });

  it('wraps long evidence under the text column', () => {
    const evidence = `${'word '.repeat(20)}end`;
    const lines = detailLines({ ...LOGO, gates: { start: { status: 'pass', evidence, at: '2026-10-30T16:29:39Z' } } });
    const row = lines.findIndex((line) => line.startsWith('start '));

    assert.deepEqual(lines.slice(row, row + 2), [
      `start   ✓  10-30 16:29  ${'word '.repeat(14)}word`,
      `${' '.repeat(24)}word word word word word end`,
    ]);
  });

  it('marks a gate that /blue:ship adopted with ~', () => {
    const gates = { code: { status: 'adopted', evidence: 'built outside BLUE: no plan approval, no code gate', at: '2026-10-31T09:00:00Z' } };
    const lines = detailLines({ ...LOGO, gates });

    assert.ok(lines.includes('code    ~  10-31 09:00  built outside BLUE: no plan approval, no code gate'), lines.join('\n'));
  });

  it('shows an adopted task with ~ on the phases it skipped, no plan approval, and its folder key in commands', () => {
    const adopted = { status: 'adopted', evidence: 'built outside BLUE: no plan approval, no code gate', at: '2026-10-31T09:00:00Z' };
    const main = tree();

    // blue-ship step 0a writes no key into an adopted task's state: the folder name is its key.
    writeTask(main, 'agent-mark-loaders', {
      key: undefined,
      adopted: true,
      branch: 'feat/agent-mark-loaders',
      phase: 'ship',
      status: 'in_progress',
      gates: { start: adopted, plan: adopted, code: adopted, ship: { status: 'pending' } },
    });

    const tasks = loadTasks([main]);
    const lines = renderDetail(tasks[0], { main }).split('\n');

    assert.equal(lines[4], 'BLUE     start ~  plan ~  code ~  ▶ ship        PR             done');
    assert.ok(lines.includes('approval    none: built outside BLUE and adopted at ship'), lines.join('\n'));
    assert.ok(lines.includes('next        /blue:ship agent-mark-loaders'), lines.join('\n'));
    assert.ok(renderList(tasks, { main }).includes('\n  start ~ ─ plan ~ ─ code ~ ─ ▶ ship ─ PR ─ merge ─ prod\n'));
  });

  it('says how the plan was approved and whether the plan files still match', () => {
    const files = { 'spec.md': '- AC1 the logo shows', 'plan.md': 'plan', 'tasks.json': '{"tasks":[]}' };
    const hash = planHashOf(writeTask(tree(), 'plan-files', {}, files));
    const approvalLine = (plan, more = {}) =>
      detailLines({ ...LOGO, ...more, approvals: plan && { plan } }, files).find((line) => line.startsWith('approval'));
    const at = '2026-10-30T21:03:32Z';

    assert.equal(approvalLine({ status: 'approved', hash, at }), 'approval    approved 10-30 21:03 · plan files still match');
    assert.equal(
      approvalLine({ status: 'approved', hash, previousHash: '0123456789abcdef', at }),
      'approval    approved again after a plan change, 10-30 21:03 · plan files still match',
    );
    assert.equal(approvalLine({ status: 'auto', hash }), 'approval    auto-approved: nobody reviewed it · plan files still match');
    assert.equal(
      approvalLine({ status: 'pending', pendingHash: hash }),
      'approval    waiting for your approval · plan files still match what you were shown',
    );
    assert.equal(
      approvalLine({ status: 'approved', hash: '0123456789abcdef', at }),
      'approval    approved 10-30 21:03 · plan files changed since: needs your approval again',
    );
    assert.equal(
      approvalLine({ status: 'pending', pendingHash: '0123456789abcdef' }),
      'approval    waiting for your approval · plan files changed since you were shown them',
    );
    assert.equal(approvalLine(undefined), 'approval    not asked yet');

    // blue-plan saves pendingHash; an autonomous run re-approves BLUE's own plan changes as auto.
    assert.equal(approvalLine({ pendingHash: hash }), 'approval    waiting for your approval · plan files still match what you were shown');
    assert.equal(
      approvalLine({ status: 'auto', hash, previousHash: '0123456789abcdef' }),
      'approval    auto-approved again after BLUE changed the plan · plan files still match',
    );
    assert.equal(
      approvalLine({ status: 'approved', hash: '0123456789abcdef', at }, { run: { autonomous: true } }),
      'approval    approved 10-30 21:03 · plan files changed: BLUE re-approves at the code gate',
    );
  });

  it('lists the tasks by wave with workstream, test style, tries and status', () => {
    const graph = {
      tasks: [
        { id: 'T2', title: 'Add the column', workstream: 'backend', dependsOn: ['T1'], files: ['libs/database/src/migrations/20261101-add-logo.ts'], tdd: false },
        { id: 'T1', title: 'Write the runbook', workstream: 'docs', dependsOn: [], files: ['docs/runbook.md'], tdd: false },
        { id: 'T3', title: 'Show the logo', workstream: 'frontend', dependsOn: ['T2'], files: ['apps/web/src/logo.tsx'], tdd: true },
        { id: 'T4', title: 'Tidy the config', workstream: 'infra', dependsOn: [], files: ['package.json'], tdd: false },
      ],
    };
    const progress = { T1: { status: 'done', attempts: 1 }, T2: { status: 'in_progress', attempts: 2 }, T3: { status: 'blocked', attempts: 3 } };
    const lines = detailLines({ ...LOGO, tasks: progress }, { 'tasks.json': graph });
    const header = lines.findIndex((line) => line.startsWith('tasks '));

    assert.deepEqual(lines.slice(header, header + 5), [
      'tasks   wave  id   workstream  tests          tries  title',
      '        1     T1   docs        prose                 ✓ Write the runbook',
      '        1     T4   infra       no test-first         · Tidy the config',
      '        2     T2   backend     migration      2      ▶ Add the column',
      '        3     T3   frontend    test-first     3      ✗ Show the logo',
    ]);
  });

  it('shows the PR from the saved state when offline', () => {
    const pr = { number: 1662, labels: ['risk/critical'], reviewers: ['a-reviewer', 'b-reviewer'], openedAt: '2026-10-31T13:22:40.974Z' };
    const lines = detailLines({ ...LOGO, phase: 'ship', pr });
    const oneLabel = detailLines({ ...LOGO, phase: 'ship', pr: { number: 1671, label: 'risk/critical' } });

    assert.ok(lines.includes('PR      ▶  10-31 13:22  #1662 · risk/critical · 2 reviewers · CI ? (offline)'), lines.join('\n'));
    assert.ok(oneLabel.includes(`PR      ▶  ${' '.repeat(13)}#1671 · risk/critical · CI ? (offline)`), oneLabel.join('\n'));
  });

  it("shows a task whose state.json can't be read as one line and where it is", () => {
    const [first, second] = detailLines('{', {}, 'broken');

    assert.match(first, /^BLUE · broken · can't read state\.json: /);
    assert.equal(second, 'in the main checkout');
  });
});

describe('nextStep', () => {
  it('follows the phase and the status', () => {
    assert.equal(nextStep({ phase: 'start', gates: { start: { status: 'pending' } } }), '/blue:start');
    assert.equal(nextStep({ phase: 'start', gates: { start: { status: 'pass' } } }), '/blue:plan');
    assert.equal(nextStep({ phase: 'plan', status: 'in_progress' }), '/blue:plan');
    assert.equal(
      nextStep({ phase: 'plan', status: 'awaiting_approval' }),
      'approve the plan: reply "approve" or run /blue:code, or say what to change',
    );
    assert.equal(nextStep({ phase: 'code', checkpoint: { step: 'T3' } }), '/blue:code · at T3');
    assert.equal(nextStep({ phase: 'ship', checkpoint: { step: 'verify-all:5' } }), '/blue:ship · at verify-all:5');
  });

  it('puts an open escalation first', () => {
    const state = {
      phase: 'code',
      status: 'blocked',
      escalations: [
        { what: 'an older question', resolved: true },
        { what: 'T2 verify failed three times', resolved: false },
      ],
    };

    assert.equal(nextStep(state), 'blocked: T2 verify failed three times');
  });

  it('names the task by its .blue folder key, which is how BLUE finds it from any worktree', () => {
    assert.equal(nextStep({ key: 'invoice-footer-logo', phase: 'code', checkpoint: { step: 'T3' } }), '/blue:code invoice-footer-logo · at T3');
    // A task that got its Linear ticket at ship keeps its slug folder (blue-ship step 0b).
    assert.equal(nextStep({ key: 'logo', source: { type: 'linear', id: 'BLU-123' }, phase: 'plan' }), '/blue:plan logo');
  });

  it('after the merge, sends the task to /blue:ship to close it out, even with an escalation left open', () => {
    const state = { key: 'BLU-123', phase: 'ship', status: 'blocked', pr: { number: 1662 }, escalations: [{ what: 'CI red after 5 rounds' }] };
    const released = { merged: true, release: 'release-v2.7.30' };

    // The ticket's next status comes from BLUE's config and can be switched off, so the step doesn't name it.
    assert.equal(nextStep(state, released), '/blue:ship BLU-123 to close out the merged task');
    assert.equal(nextStep({ ...state, phase: 'done' }, released), 'nothing: in production with release-v2.7.30');
  });
});

describe('renderList', () => {
  it('lists the tasks in progress newest first, then the unreadable ones, and counts the done ones', () => {
    const main = tree();
    const nested = join(main, '.claude', 'worktrees', 'blu-123');

    mkdirSync(nested, { recursive: true });
    writeTask(main, 'older', { phase: 'code', updatedAt: '2026-10-30T10:00:00Z', checkpoint: { step: 'T2' } });
    writeTask(nested, 'BLU-123', {
      source: { id: 'BLU-123', title: 'Round the totals' },
      phase: 'plan',
      status: 'awaiting_approval',
      updatedAt: '2026-10-31T10:00:00Z',
    });
    writeTask(main, 'shipped', { phase: 'done', updatedAt: '2026-10-31T12:00:00Z' });
    writeTask(main, 'broken', '{');

    const lines = renderList(loadTasks([main, nested]), { main }).split('\n');

    assert.deepEqual(lines.slice(0, 13), [
      'BLUE · 2 tasks in progress',
      '',
      'BLU-123  Round the totals',
      '  start ✓ ─ ▶ plan ─ code ─ ship ─ PR ─ merge ─ prod',
      '  next: approve the plan: reply "approve" or run /blue:code BLU-123, or say what to change',
      '  in .claude/worktrees/blu-123',
      '',
      'older',
      '  start ✓ ─ plan ✓ ─ ▶ code ─ ship ─ PR ─ merge ─ prod',
      '  next: /blue:code older · at T2',
      '  in the main checkout',
      '',
      lines[12],
    ]);
    assert.match(lines[12], /^broken {2}can't read state\.json: /);
    assert.deepEqual(lines.slice(13), ['  in the main checkout', '', '1 done task not listed.']);
  });

  it('wraps a long next step under itself without dropping words', () => {
    const what = Array.from({ length: 30 }, (_, index) => `step${index + 1}`).join(' ');
    const main = tree();

    writeTask(main, 'stuck', { phase: 'code', status: 'blocked', escalations: [{ what }] });

    const lines = renderList(loadTasks([main]), { main }).split('\n');
    const next = lines.slice(lines.findIndex((line) => line.startsWith('  next: ')), -1);

    assert.equal(next.map((line) => line.trim()).join(' '), `next: blocked: ${what}`);
    assert.ok(next.slice(1).every((line) => line.startsWith(`${' '.repeat(8)}step`)), next.join('\n'));
    assert.ok(lines.every((line) => [...line].length <= 100), lines.join('\n'));
  });
});

describe('status --line', () => {
  it("prints one line for the task of the session's folder, taken from the status line JSON on stdin", () => {
    const main = tree();
    const other = tree();

    writeTask(other, 'pricing-ref', PRICING);

    const stdin = JSON.stringify({ cwd: main, workspace: { current_dir: other } });
    const io = stubIo({ trees: [main, other], branch: 'feat/pricing-ref', stdin });

    assert.deepEqual(status(['--line'], io), { text: 'BLUE BLU-142 · PR #1662 · in review', code: 0 });
    assert.deepEqual(
      io.gitCalls.map((call) => call.dir),
      [other, other],
    );
  });

  it("uses the process's folder when stdin has no status line JSON", () => {
    const main = tree();

    writeTask(main, 'BLU-123', LOGO);

    const io = stubIo({ trees: [main], branch: LOGO.branch });

    assert.deepEqual(status(['--line'], io), { text: 'BLUE BLU-123 · code T2 · /blue:code', code: 0 });
  });

  it('prints nothing and exits 0 when the branch has no task or git fails', () => {
    const main = tree();

    writeTask(main, 'BLU-123', LOGO);

    assert.deepEqual(status(['--line'], stubIo({ trees: [main], branch: 'main' })), { text: '', code: 0 });
    assert.deepEqual(
      status(['--line'], {
        ...stubIo({ trees: [main] }),
        git: () => {
          throw new BlueStatusError('not a git repository');
        },
      }),
      { text: '', code: 0 },
    );
  });

  it('keeps an escalation written over several lines on one line', () => {
    const main = tree();

    writeTask(main, 'BLU-123', { ...LOGO, status: 'blocked', escalations: [{ what: 'T2 verify failed:\n  the totals test\tstill fails' }] });

    assert.equal(
      status(['--line'], stubIo({ trees: [main], branch: LOGO.branch })).text,
      'BLUE BLU-123 · code T2 · blocked: T2 verify failed: the totals test still fails',
    );
  });

  it('cuts the line to $COLUMNS', () => {
    const main = tree();

    writeTask(main, 'pricing-ref', PRICING);

    assert.equal(status(['--line'], stubIo({ trees: [main], branch: 'feat/pricing-ref', columns: 20 })).text, 'BLUE BLU-142 · PR #…');
  });

  it('runs as a process with the JSON piped in from another folder', () => {
    const repo = gitRepo(LOGO.branch);

    writeTask(repo, 'BLU-123', LOGO);

    assert.equal(
      runScript(['--line'], ROOT, JSON.stringify({ workspace: { current_dir: repo } })),
      'BLUE BLU-123 · code T2 · /blue:code\n',
    );
  });

  it('waits for the JSON when stdin closes after the script has started', { timeout: 10_000 }, async () => {
    const repo = gitRepo(LOGO.branch);

    writeTask(repo, 'BLU-123', LOGO);

    const child = spawn(process.execPath, [SCRIPT, '--line'], { cwd: ROOT, env: ENV });
    const closed = new Promise((resolve) => child.on('close', resolve));
    let output = '';

    child.stdout.on('data', (chunk) => {
      output += chunk;
    });
    child.stdin.on('error', (error) => assert.equal(error.code, 'EPIPE')); // a script that already exited closed the pipe
    child.stdin.write(JSON.stringify({ workspace: { current_dir: repo } }));
    await new Promise((resolve) => setTimeout(resolve, 150));
    child.stdin.end();
    await closed;

    assert.equal(output, 'BLUE BLU-123 · code T2 · /blue:code\n');
  });

  it('shows a merged task as merged, even with an escalation left open', () => {
    const main = tree();

    writeTask(main, 'BLU-123', { ...LOGO, phase: 'done', status: 'complete', escalations: [{ what: 'CI red after 5 rounds' }] });

    assert.equal(status(['--line'], stubIo({ trees: [main], branch: LOGO.branch })).text, 'BLUE BLU-123 · merged');
  });
});

describe('read only', () => {
  it('writes no file in any mode', () => {
    const repo = gitRepo(LOGO.branch);

    writeTask(repo, 'BLU-123', LOGO, { 'spec.md': '- AC1 the logo shows', 'plan.md': 'plan', 'tasks.json': { tasks: [] } });

    const before = snapshot(repo);

    for (const args of [[], ['all'], ['blu-123'], ['--offline'], ['all', '--offline']]) runScript(args, repo);
    runScript(['--line'], repo, JSON.stringify({ workspace: { current_dir: repo } }));

    assert.deepEqual(snapshot(repo), before);
  });
});

let runs = 0;

// A check run from a GitHub Actions workflow (CI unless named). GitHub numbers runs in the order it makes
// them, so each call makes a newer run.
function checkRun(name, conclusion, status = 'COMPLETED', workflow = 'CI') {
  runs += 1;

  return { __typename: 'CheckRun', name, status, conclusion, databaseId: runs, checkSuite: { workflowRun: { workflow: { name: workflow } } } };
}

const GREEN = [checkRun('Test Suite', 'SUCCESS')];

// One PR as GitHub's GraphQL API returns it. mergeState is GitHub's merge verdict and ci its rollup state for
// the head commit's checks; threads lists isResolved for each review thread; approvals counts the latest
// approving review of each writer.
function prNode({
  state = 'OPEN',
  mergeState = 'CLEAN',
  review = 'APPROVED',
  mergeSha = null,
  threads = [],
  checks = [],
  ci = 'SUCCESS',
  labels = [],
  approvals = 0,
  draft = false,
} = {}) {
  return {
    state,
    mergeStateStatus: mergeState,
    reviewDecision: review,
    isDraft: draft,
    labels: { nodes: labels.map((name) => ({ name })) },
    latestOpinionatedReviews: { nodes: Array.from({ length: approvals }, () => ({ state: 'APPROVED' })) },
    mergeCommit: mergeSha ? { oid: mergeSha } : null,
    reviewThreads: { totalCount: threads.length, nodes: threads.map((isResolved) => ({ isResolved })) },
    commits: {
      nodes: [{ commit: { statusCheckRollup: checks.length > 0 ? { state: ci, contexts: { totalCount: checks.length, nodes: checks } } : null } }],
    },
  };
}

// GitHub's answer to the one query: main's head checks, then p<number> and b<number> (the compare) per PR.
function ghAnswer({ main = [], prs = {} }) {
  return { data: { repository: { main: { target: { statusCheckRollup: { contexts: { totalCount: main.length, nodes: main } } } }, ...prs } } };
}

// The detail view of the PRICING task (or the state given), with GitHub and the extra git calls as given.
function pricingView({ args = ['BLU-142'], gh, moreGit, state = PRICING } = {}) {
  const main = tree();

  writeTask(main, 'pricing-ref', state);

  const io = stubIo({ trees: [main], gh, moreGit });
  const { text, code } = status(args, io);

  assert.equal(code, 0);

  return { lines: text.split('\n'), io };
}

describe('live GitHub data', () => {
  it("makes one GraphQL call for every PR in the view and main's head checks", () => {
    const main = tree();

    writeTask(main, 'pricing-ref', PRICING);
    writeTask(main, 'invoicing', { branch: 'feat/invoicing', phase: 'ship', pr: { number: 1671 } });

    const gh = () =>
      ghAnswer({
        prs: { p1662: prNode({ checks: GREEN }), p1671: prNode({ review: 'REVIEW_REQUIRED', mergeState: 'BLOCKED', checks: GREEN }) },
      });
    const io = stubIo({ trees: [main], gh });
    const { text } = status(['all'], io);

    assert.equal(io.ghCalls.length, 1);

    for (const part of [
      'main: ref(qualifiedName:"refs/heads/main")',
      'p1662: pullRequest(number:1662)',
      'p1671: pullRequest(number:1671)',
      'b1662: ref(qualifiedName:"refs/heads/main"){compare(headRef:"feat/pricing-ref")',
      'mergeStateStatus',
      'isDraft',
      'labels(first:20){nodes{name}}',
      'latestOpinionatedReviews(first:20,writersOnly:true){nodes{state}}',
      'statusCheckRollup{state ',
      'databaseId',
      'checkSuite{workflowRun{workflow{name}}}',
    ]) {
      assert.ok(io.ghCalls[0].includes(part), part);
    }

    assert.ok(text.includes('  next: merge PR #1662\n'), text);
    assert.ok(text.includes('  next: wait for an approving review\n'), text);
  });

  it('makes no GitHub call with --offline or --line', () => {
    const { io } = pricingView({ args: ['BLU-142', '--offline'], moreGit: (args) => (args[0] === 'log' ? '' : undefined) });

    assert.deepEqual(io.ghCalls, []);

    // On the task's own branch, with a gh that would answer.
    const main = tree();

    writeTask(main, 'pricing-ref', PRICING);

    const line = stubIo({ trees: [main], branch: PRICING.branch, gh: () => ghAnswer({ prs: { p1662: prNode({ checks: GREEN }) } }) });

    assert.deepEqual(status(['--line'], line), { text: 'BLUE BLU-142 · PR #1662 · in review', code: 0 });
    assert.deepEqual(line.ghCalls, []);
  });

  it("still renders when GitHub doesn't answer, with CI ?", () => {
    const { lines } = pricingView({ moreGit: (args) => (args[0] === 'log' ? '' : undefined) });

    assert.ok(lines.includes("PR      ▶  10-31 13:22  #1662 · risk/critical · 1 reviewer · CI ? (GitHub didn't answer)"), lines.join('\n'));
    assert.ok(lines.includes('next        PR #1662 is open; run again for CI and reviews'), lines.join('\n'));
  });

  it("reads a PR number saved as text, and shows GitHub's labels rather than the saved ones", () => {
    const state = { ...PRICING, pr: { ...PRICING.pr, number: '1662' } };
    const { lines, io } = pricingView({ state, gh: () => ghAnswer({ prs: { p1662: prNode({ labels: ['risk/mid'], checks: GREEN }) } }) });

    assert.equal(io.ghCalls.length, 1);
    assert.ok(lines.includes('PR      ▶  10-31 13:22  #1662 · risk/mid · 1 reviewer · CI 1/1 green · 0 open threads'), lines.join('\n'));
    assert.ok(lines.includes('next        merge PR #1662'), lines.join('\n'));
  });

  it("shows checks, open threads, the review, GitHub's merge state and how far the branch is behind main", () => {
    const checks = [checkRun('Test Suite', 'SUCCESS'), checkRun('Lint', null, 'IN_PROGRESS'), checkRun('Terraform Plan', 'SKIPPED')];
    const pr = prNode({ review: 'REVIEW_REQUIRED', mergeState: 'BLOCKED', threads: [false, true], checks, ci: 'PENDING', labels: ['risk/critical'] });
    const gh = () => ghAnswer({ prs: { p1662: pr, b1662: { compare: { behindBy: 3 } } } });
    const { lines } = pricingView({ gh });
    const row = lines.findIndex((line) => line.startsWith('PR '));

    assert.deepEqual(lines.slice(row, row + 2), [
      'PR      ▶  10-31 13:22  #1662 · risk/critical · 1 reviewer · CI 2/3 green, 1 running · 1 open thread',
      `${' '.repeat(24)}review required · merge blocked · 3 commits behind main`,
    ]);
    assert.ok(lines.includes('next        /blue:babysit-pr 1662 to answer 1 open thread'), lines.join('\n'));
  });

  it('labels a red check that also fails on main and leaves it out of the fix count', () => {
    const checks = [checkRun('Test Suite', 'FAILURE'), checkRun('Dependency Audit', 'FAILURE'), checkRun('Build', 'SUCCESS')];
    const pr = prNode({ checks, ci: 'FAILURE', mergeState: 'UNSTABLE', labels: ['risk/critical'] });
    const gh = () => ghAnswer({ main: [checkRun('Test Suite', 'FAILURE')], prs: { p1662: pr, b1662: { compare: { behindBy: 0 } } } });
    const { lines } = pricingView({ gh });
    const row = lines.findIndex((line) => line.startsWith('PR '));

    assert.deepEqual(lines.slice(row, row + 3), [
      'PR      ▶  10-31 13:22  #1662 · risk/critical · 1 reviewer · CI 1/3 green, 2 red · 0 open threads',
      `${' '.repeat(24)}approved · can merge with checks not all green · up to date with main`,
      `${' '.repeat(24)}red: Test Suite (also red on main), Dependency Audit`,
    ]);
    assert.ok(lines.includes('next        /blue:babysit-pr 1662 to fix 1 red check'), lines.join('\n'));
  });

  it('counts a check as red on main only when main runs the same workflow, not just the same name', () => {
    const plan = 'Terraform Plan (development)';
    const gh = () =>
      ghAnswer({ main: [checkRun(plan, 'FAILURE', 'COMPLETED', 'Deploy')], prs: { p1662: prNode({ checks: [checkRun(plan, 'FAILURE')] }) } });
    const { lines } = pricingView({ gh });

    assert.ok(lines.includes(`${' '.repeat(24)}red: ${plan}`), lines.join('\n'));
    assert.ok(lines.includes('next        /blue:babysit-pr 1662 to fix 1 red check'), lines.join('\n'));
  });

  it("gives no label to a red check main doesn't run, and hints at merging main", () => {
    const gh = () =>
      ghAnswer({
        main: [checkRun('Deploy core-api', 'SUCCESS')],
        prs: { p1662: prNode({ checks: [checkRun('Dependency Audit', 'FAILURE')] }), b1662: { compare: { behindBy: 6 } } },
      });
    const { lines } = pricingView({ gh });

    assert.ok(lines.includes(`${' '.repeat(24)}red: Dependency Audit`), lines.join('\n'));

    const next = lines.findIndex((line) => line.startsWith('next '));

    assert.deepEqual(lines.slice(next, next + 2), [
      'next        /blue:babysit-pr 1662 to fix 1 red check (6 commits behind main: merging main may fix',
      `${' '.repeat(12)}it)`,
    ]);
  });

  it('asks one approval of a risk/critical PR, like any other, as the main ruleset does', () => {
    const next = (parts) =>
      pricingView({ gh: () => ghAnswer({ prs: { p1662: prNode({ labels: ['risk/critical'], checks: GREEN, ...parts }) } }) }).lines.find(
        (line) => line.startsWith('next '),
      );

    assert.equal(next({ approvals: 1 }), 'next        merge PR #1662');
    assert.equal(next({ approvals: 0, review: 'REVIEW_REQUIRED', mergeState: 'BLOCKED' }), 'next        wait for an approving review');
  });

  it('says to mark a draft PR ready for review', () => {
    const { lines } = pricingView({ gh: () => ghAnswer({ prs: { p1662: prNode({ draft: true, review: 'REVIEW_REQUIRED', mergeState: 'BLOCKED' }) } }) });

    assert.ok(lines.includes(`${' '.repeat(24)}draft · review required · merge blocked`), lines.join('\n'));
    assert.ok(lines.includes('next        mark PR #1662 ready for review'), lines.join('\n'));
  });

  it("says merge only when GitHub's merge state allows it, and otherwise what it waits for", () => {
    const next = (pr, main = []) =>
      pricingView({ gh: () => ghAnswer({ main, prs: { p1662: pr } }) }).lines.find((line) => line.startsWith('next '));
    const coderabbit = { __typename: 'CheckRun', name: 'CodeRabbit', status: 'COMPLETED', conclusion: 'SUCCESS', checkSuite: { workflowRun: null } };

    const past100 = (ci) => {
      const pr = prNode({ checks: GREEN, ci });

      pr.commits.nodes[0].commit.statusCheckRollup.contexts.totalCount = 150;

      return pr;
    };

    const red = [checkRun('Test Suite', 'FAILURE')];

    assert.equal(next(prNode({ checks: GREEN })), 'next        merge PR #1662');
    assert.equal(next(prNode({ checks: GREEN, mergeState: 'HAS_HOOKS' })), 'next        merge PR #1662');
    // Right after a push only CodeRabbit has reported, and GitHub blocks the merge until CI reports.
    assert.equal(next(prNode({ checks: [coderabbit], mergeState: 'BLOCKED' })), 'next        wait for CI to start');
    assert.equal(next(prNode({ checks: GREEN, mergeState: 'BLOCKED' })), 'next        open PR #1662 on GitHub to see what blocks the merge');
    assert.equal(
      next(prNode({ checks: GREEN, mergeState: 'BEHIND' })),
      'next        run gh pr update-branch 1662: GitHub requires the branch to be up to date with main',
    );
    assert.equal(next(prNode({ checks: GREEN, mergeState: 'UNKNOWN' })), 'next        wait for GitHub to check whether PR #1662 can merge');
    assert.equal(next(prNode({ checks: GREEN, mergeState: 'DIRTY' })), 'next        /blue:babysit-pr 1662 to resolve the merge conflicts');
    // Past the first 100 checks, GitHub's rollup state speaks for the ones this view didn't read.
    assert.equal(next(past100('SUCCESS')), 'next        merge PR #1662');
    assert.equal(next(past100('PENDING')), 'next        check PR #1662 on GitHub: it has more checks or threads than this view reads');
    // GitHub lets a PR merge past checks that aren't required, here red on main too.
    assert.equal(
      next(prNode({ checks: red, ci: 'FAILURE', mergeState: 'UNSTABLE' }), red),
      'next        merge PR #1662: its red checks are red on main too',
    );
  });

  it('sends requested changes to babysit-pr with the other fixes, ahead of any wait', () => {
    const next = (pr) => pricingView({ gh: () => ghAnswer({ prs: { p1662: pr } }) }).lines.find((line) => line.startsWith('next '));
    const changes = { review: 'CHANGES_REQUESTED', mergeState: 'BLOCKED' };

    assert.equal(
      next(prNode({ ...changes, checks: [checkRun('Lint', null, 'IN_PROGRESS')], ci: 'PENDING' })),
      'next        /blue:babysit-pr 1662 to address the requested changes',
    );
    assert.equal(
      next(prNode({ ...changes, threads: [false], checks: GREEN })),
      'next        /blue:babysit-pr 1662 to answer 1 open thread and address the requested changes',
    );
  });

  it('counts only the newest run of each check, so a run that failed or was cancelled and then ran again is not red', () => {
    const slackCancelled = checkRun('Send Slack Notification', 'CANCELLED', 'COMPLETED', 'PR Slack Notification');
    const lintGreen = checkRun('Lint', 'SUCCESS');
    const slackGreen = checkRun('Send Slack Notification', 'SUCCESS', 'COMPLETED', 'PR Slack Notification');
    const lintRed = checkRun('Lint', 'FAILURE');
    // GitHub doesn't list the runs in the order it made them.
    const checks = [lintRed, slackGreen, checkRun('Test Suite', 'SUCCESS'), slackCancelled, lintGreen];
    const { lines } = pricingView({ gh: () => ghAnswer({ prs: { p1662: prNode({ checks, ci: 'FAILURE', mergeState: 'UNSTABLE' }) } }) });

    assert.ok(lines.includes('PR      ▶  10-31 13:22  #1662 · 1 reviewer · CI 2/3 green, 1 red · 0 open threads'), lines.join('\n'));
    assert.ok(lines.includes(`${' '.repeat(24)}red: Lint`), lines.join('\n'));
    assert.ok(lines.includes('next        /blue:babysit-pr 1662 to fix 1 red check'), lines.join('\n'));
  });

  it("says gh's token can't read the PR when GitHub refuses it, not that there is no such PR", () => {
    const forbidden = ghAnswer({ prs: { p1662: null } });
    const hidden = {
      data: { repository: null },
      errors: [{ type: 'NOT_FOUND', path: ['repository'], message: "Could not resolve to a Repository with the name 'acme/app'." }],
    };

    forbidden.errors = [{ type: 'FORBIDDEN', path: ['repository', 'p1662'], message: 'Resource not accessible by personal access token' }];

    for (const answer of [forbidden, hidden]) {
      const { lines } = pricingView({ gh: () => answer, moreGit: (args) => (args[0] === 'log' ? '' : undefined) });

      assert.ok(lines.includes("PR      ▶  10-31 13:22  #1662 · risk/critical · 1 reviewer · CI ? (gh's token can't read it)"), lines.join('\n'));
      assert.ok(lines.includes("next        gh's token can't read PR #1662: check gh auth status"), lines.join('\n'));
    }
  });

  it('says when gh is signed out or missing, instead of asking to run again', () => {
    const failing = (cause) => () => {
      throw new BlueStatusError('gh api graphql failed', { cause });
    };

    const view = (cause) => pricingView({ gh: failing(cause), moreGit: (args) => (args[0] === 'log' ? '' : undefined) }).lines;
    const signedOut = view({ status: 4 });
    const missing = view({ code: 'ENOENT' });

    assert.ok(signedOut.includes("PR      ▶  10-31 13:22  #1662 · risk/critical · 1 reviewer · CI ? (gh isn't signed in)"), signedOut.join('\n'));
    assert.ok(signedOut.includes('next        run gh auth login, then run again for CI and reviews'), signedOut.join('\n'));
    assert.ok(missing.includes("PR      ▶  10-31 13:22  #1662 · risk/critical · 1 reviewer · CI ? (gh isn't installed)"), missing.join('\n'));
    assert.ok(missing.includes('next        install the GitHub CLI (gh), then run again for CI and reviews'), missing.join('\n'));
  });
});

// A stand-in for gh, first on PATH. It prints stdout.txt, coloured the way gh colours its JSON when
// CLICOLOR_FORCE or GH_FORCE_TTY asks for colour, prints stderr.txt to stderr and exits with exit.txt.
const FAKE_GH = String.raw`#!/usr/bin/env node
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const read = (name) => readFileSync(join(__dirname, name), 'utf8');
const forced = (name) => Boolean(process.env[name]) && process.env[name] !== '0';
const text = read('stdout.txt');

process.stdout.write(forced('CLICOLOR_FORCE') || forced('GH_FORCE_TTY') ? '\u001b[1;38m' + text + '\u001b[m' : text);
process.stderr.write(read('stderr.txt'));
process.exitCode = Number(read('exit.txt'));
`;

function fakeGh({ stdout, stderr = '', exit = 0 }) {
  const dir = tree();

  writeFileSync(join(dir, 'stdout.txt'), stdout);
  writeFileSync(join(dir, 'stderr.txt'), stderr);
  writeFileSync(join(dir, 'exit.txt'), String(exit));
  writeFileSync(join(dir, 'gh'), FAKE_GH);
  chmodSync(join(dir, 'gh'), 0o755);

  return dir;
}

// The script run as a process in a repository holding the given tasks, with the fake gh first on PATH.
function runWithGh(args, gh, { env = {}, tasks = { 'pricing-ref': PRICING } } = {}) {
  const repo = gitRepo(PRICING.branch);

  for (const [key, state] of Object.entries(tasks)) writeTask(repo, key, state);

  return runScript(args, repo, '', SCRIPT, { ...ENV, ...env, PATH: `${gh}${delimiter}${ENV.PATH}` });
}

describe('gh as a process', () => {
  it('reads GitHub when the shell forces colour on', () => {
    const gh = fakeGh({ stdout: JSON.stringify(ghAnswer({ prs: { p1662: prNode({ checks: GREEN }) } })) });
    const output = runWithGh([], gh, { env: { CLICOLOR_FORCE: '1', GH_FORCE_TTY: '1' } });

    assert.ok(output.includes('PR      ▶  10-31 13:22  #1662 · 1 reviewer · CI 1/1 green · 0 open threads\n'), output);
    assert.ok(output.includes('next        merge PR #1662\n'), output);
  });

  it('says gh is signed out when GitHub refuses its token, as it does an expired one', () => {
    // What gh 2.85 prints for a bad token: GitHub's 401 body on stdout, then exit 1.
    const body = JSON.stringify({ message: 'Bad credentials', documentation_url: 'https://docs.github.com/rest', status: '401' }, null, 2);
    const output = runWithGh([], fakeGh({ stdout: body, stderr: 'gh: Bad credentials (HTTP 401)\n', exit: 1 }));

    assert.ok(output.includes("#1662 · risk/critical · 1 reviewer · CI ? (gh isn't signed in)\n"), output);
    assert.ok(output.includes('next        run gh auth login, then run again for CI and reviews\n'), output);
  });

  it('uses the data gh prints when it exits 1 because one PR number no longer resolves', () => {
    const answer = ghAnswer({ prs: { p1662: prNode({ checks: GREEN }), p1671: null } });

    answer.errors = [{ type: 'NOT_FOUND', path: ['repository', 'p1671'], message: 'Could not resolve to a PullRequest with the number of 1671.' }];

    const gh = fakeGh({ stdout: JSON.stringify(answer), stderr: 'gh: Could not resolve to a PullRequest with the number of 1671.\n', exit: 1 });
    const invoicing = { branch: 'feat/invoicing', phase: 'ship', pr: { number: 1671 } };
    const output = runWithGh(['all'], gh, { tasks: { 'pricing-ref': PRICING, invoicing } });

    assert.ok(output.includes('  next: merge PR #1662\n'), output);
    assert.ok(output.includes('  next: GitHub has no PR #1671: check pr.number in state.json\n'), output);
  });
});

describe('after merge', () => {
  const merged = () => ghAnswer({ prs: { p1662: prNode({ state: 'MERGED', mergeSha: 'abc1234def5678', labels: ['risk/critical'] }) } });
  const done = { ...PRICING, phase: 'done', status: 'complete' };
  // The task's folder key, which is how BLUE finds it; the ticket's next status comes from BLUE's config.
  const closeOut = 'next        /blue:ship pricing-ref to close out the merged task';

  it('shows merge and dev done, staging unknown, and production from the first release tag that contains it', () => {
    const tags = (args) => (args[0] === 'tag' ? 'release-v2.7.30\nrelease-v2.7.31' : undefined);
    const { lines, io } = pricingView({ gh: merged, moreGit: tags });

    assert.ok(lines[3].endsWith('dev ✓  staging ?  prod ✓'), lines[3]);
    assert.ok(lines[4].includes('PR #1662 ✓') && lines[4].endsWith('done ✓'), lines[4]);
    assert.equal(lines[5].trimStart(), 'release-v2.7.30 ▲');
    assert.equal(lines[5].indexOf('▲'), lines[3].indexOf('prod ✓'));
    assert.ok(lines.includes('PR      ✓  10-31 13:22  #1662 · risk/critical · 1 reviewer · merged as abc1234de'), lines.join('\n'));
    assert.ok(lines.includes(closeOut), lines.join('\n'));
    assert.ok(
      io.gitCalls.some((call) => call.args === 'tag --contains abc1234def5678 --list release-v* --sort=v:refname --no-column'),
      io.gitCalls.map((call) => call.args).join('\n'),
    );
    assert.ok(pricingView({ state: done, gh: merged, moreGit: tags }).lines.includes('next        nothing: in production with release-v2.7.30'));
  });

  it('waits for a release tag when none contains the merge commit', () => {
    const { lines } = pricingView({ state: done, gh: merged, moreGit: (args) => (args[0] === 'tag' ? '' : undefined) });

    assert.ok(lines[3].endsWith('dev ✓  staging ?  ▶ prod'), lines[3]);
    assert.equal(lines[5].trimStart(), 'waiting for a release tag ▲');
    assert.equal(lines[5].indexOf('▲'), lines[3].indexOf('▶ prod'));
    assert.ok(lines.includes('next        wait for a release tag to take it to production'), lines.join('\n'));
  });

  it('finds the merge offline by the (#n) that ends a commit title on origin/main', () => {
    const log = ['abc1234def5678 feat(ar): attach a contract (BLU-142) (#1662)', 'fff0000aaa1111 docs: see #1662 for the background'].join('\n');
    const { lines, io } = pricingView({
      args: ['BLU-142', '--offline'],
      moreGit: (args) => ({ log, tag: '' })[args[0]],
    });

    assert.ok(lines.includes('PR      ✓  10-31 13:22  #1662 · risk/critical · 1 reviewer · merged as abc1234de'), lines.join('\n'));
    assert.ok(lines.includes(closeOut), lines.join('\n'));
    assert.ok(io.gitCalls.some((call) => call.args.startsWith('log origin/main')));
    assert.deepEqual(io.ghCalls, []);
  });

  it('ignores a commit whose title only mentions the number or ends with a longer one', () => {
    const log = ['abc1234def5678 feat: something else (#16620)', 'fff0000aaa1111 docs: see #1662 for the background'].join('\n');
    const { lines } = pricingView({ args: ['BLU-142', '--offline'], moreGit: (args) => ({ log, tag: '' })[args[0]] });

    assert.ok(lines.includes('next        PR #1662 is open; run without --offline for CI and reviews'), lines.join('\n'));
  });

  it('treats a done task as merged before this clone has fetched the merge commit', () => {
    const { lines } = pricingView({ state: done, args: ['BLU-142', '--offline'], moreGit: (args) => (args[0] === 'log' ? '' : undefined) });

    assert.equal(lines[5].trimStart(), 'release unknown until you fetch ▲');
    assert.ok(lines.includes('PR      ✓  10-31 13:22  #1662 · risk/critical · 1 reviewer · merged'), lines.join('\n'));
    assert.ok(lines.includes('next        merged: fetch origin to see which release has it'), lines.join('\n'));
  });

  it('walks origin/main once for every PR it looks up offline', () => {
    const main = tree();
    const log = 'abc1234def5678 feat(ar): attach a contract (BLU-142) (#1662)';

    writeTask(main, 'pricing-ref', PRICING);
    writeTask(main, 'invoicing', { branch: 'feat/invoicing', phase: 'ship', pr: { number: 1671 } });

    const io = stubIo({ trees: [main], moreGit: (args) => ({ log, tag: '' })[args[0]] });
    const { text } = status(['all', '--offline'], io);

    assert.equal(io.gitCalls.filter((call) => call.args.startsWith('log ')).length, 1);
    assert.ok(text.includes('  next: /blue:ship pricing-ref to close out the merged task\n'), text);
    assert.ok(text.includes('  next: PR #1671 is open; run without --offline for CI and reviews\n'), text);
  });
});
