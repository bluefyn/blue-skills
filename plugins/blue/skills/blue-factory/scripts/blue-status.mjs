#!/usr/bin/env node
// BLUE helper for /blue:status (the blue plugin: skills/blue-factory). Read only: it writes nothing.
//
// Usage:
//   node blue-status.mjs          the current branch's task in detail; without one, a line saying so, then the list
//   node blue-status.mjs all      every task in progress, most recently updated first
//   node blue-status.mjs <key>    one task in detail, by BLUE key, ticket id or branch, in any case
//   --offline                     no GitHub call
//   --line                        one line for Claude Code's status line. The session's folder comes from the
//                                 status line JSON on stdin; it never calls GitHub and always exits 0.

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, relative, sep } from 'node:path';
import { isatty } from 'node:tty';
import { pathToFileURL } from 'node:url';

import { isProseFile } from './triage.mjs';
import { planHashOf, planWaves } from './blue-check.mjs';

const USAGE = 'usage: blue-status.mjs [all | <key>] [--offline] [--line]';

const WIDTH = 100;

// The team's process, each stage with the BLUE phase that covers it. BLUE's part ends at merge, so the
// stages after it have no phase.
const STAGES = [
  ['ticket', 'start'],
  ['design', 'plan'],
  ['build', 'code'],
  ['local review', 'ship'],
  ['GitHub review', 'PR'],
  ['merge', 'done'],
  ['dev'],
  ['staging'],
  ['prod'],
];

const stageAt = (name) => STAGES.findIndex(([stage]) => stage === name);

const PR_STAGE = stageAt('GitHub review');

const STAGING_STAGE = stageAt('staging');

const PROD_STAGE = stageAt('prod');

// BLUE's phases before the PR, in order. Each has a gate.
const PHASES = STAGES.slice(0, PR_STAGE).map(([, phase]) => phase);

const GATE_MARKS = { pass: '✓', adopted: '~', pending: '·' };

const TASK_MARKS = { done: '✓', in_progress: '▶', blocked: '✗' };

// The task table's columns between its 8-column label and the title, with their widths.
const TASK_COLUMNS = [
  ['wave', 6],
  ['id', 5],
  ['workstream', 12],
  ['tests', 15],
  ['tries', 7],
];

const TITLE_COLUMN = 8 + TASK_COLUMNS.reduce((sum, [, width]) => sum + width, 0);

// Why a PR has no live data, as its row says it.
const NO_LIVE = {
  offline: 'offline',
  unreachable: "GitHub didn't answer",
  'signed-out': "gh isn't signed in",
  'no-gh': "gh isn't installed",
  refused: "gh's token can't read it",
  missing: 'GitHub has no such PR',
};

// GraphQL error types that mean gh's token may not read what was asked for.
const REFUSED = new Set(['FORBIDDEN', 'INSUFFICIENT_SCOPES', 'NOT_FOUND']);

// What the view knows beyond the saved state: live GitHub data (or why there is none), whether the PR
// has merged, and the release that took it to production.
const OFFLINE = { live: null, reason: 'offline', merged: false, release: null };

// Check results GitHub reports that count as red. A check that hasn't finished is running.
const RED = new Set(['FAILURE', 'ERROR', 'TIMED_OUT', 'CANCELLED', 'ACTION_REQUIRED', 'STARTUP_FAILURE']);

// /blue:babysit-pr reads a PR with the same pieces (pr-feedback.mjs imports CHECKS, PR_FIELDS, MERGE_READY,
// readPr and redCheckIds), so this view and babysit agree on what the checks, the merge verdict and the
// reviews say.
export const CHECKS =
  'contexts(first:100){totalCount nodes{__typename ... on CheckRun{name status conclusion databaseId checkSuite{workflowRun{workflow{name}}}} ... on StatusContext{context state}}}';

// The fields of a pull request that readPr reads.
export const PR_FIELDS = `state isDraft mergeStateStatus reviewDecision mergeCommit{oid} labels(first:20){nodes{name}} latestOpinionatedReviews(first:20,writersOnly:true){nodes{state}} reviewThreads(first:100){totalCount nodes{isResolved}} commits(last:1){nodes{commit{statusCheckRollup{state ${CHECKS}}}}}`;

const REVIEW = { APPROVED: 'approved', CHANGES_REQUESTED: 'changes requested', REVIEW_REQUIRED: 'review required' };

// GitHub's merge verdict for a PR (mergeStateStatus), as its row says it.
const MERGE_STATE = {
  CLEAN: 'can merge',
  HAS_HOOKS: 'can merge',
  UNSTABLE: 'can merge with checks not all green',
  BLOCKED: 'merge blocked',
  BEHIND: 'merge blocked until updated with main',
  DIRTY: 'merge conflicts',
  DRAFT: 'merge blocked',
  UNKNOWN: 'merge state unknown',
};

// The verdicts under which GitHub lets the PR merge. UNSTABLE means checks that aren't required are failing.
export const MERGE_READY = new Set(['CLEAN', 'HAS_HOOKS', 'UNSTABLE']);

// reason, when given, says why gh gave no data (a NO_LIVE key).
export class BlueStatusError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = 'BlueStatusError';
    if (options?.reason) this.reason = options.reason;
  }
}

export const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

const length = (text) => [...text].length;

const pad = (text, width) => text + ' '.repeat(Math.max(0, width - length(text)));

const cut = (text, width) => (length(text) > width ? `${[...text].slice(0, width - 1).join('')}…` : text);

const two = (number) => String(number).padStart(2, '0');

// Local month-day hour:minute, or '' for a missing or unreadable time.
function when(iso) {
  const date = new Date(iso ?? '');
  if (Number.isNaN(date.getTime())) return '';

  return `${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

// Words into lines of at most width columns. Text left over after maxLines ends the last line with ….
function wrap(text, width, maxLines = 2) {
  const lines = [];
  let line = '';

  for (const word of String(text ?? '')
    .split(/\s+/)
    .filter(Boolean)) {
    if (line && length(line) + 1 + length(word) > width) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }

  if (line) lines.push(line);
  if (lines.length > maxLines) lines.splice(maxLines - 1, lines.length, lines.slice(maxLines - 1).join(' '));

  return lines.map((each) => cut(each, width));
}

// The ticket id when the task has one, else its BLUE key. Either may have been saved as a number.
const idOf = (task) => String(task.state?.source?.id || task.key);

const titleOf = (task) => String(task.state?.source?.title || task.state?.slug || '');

// The PR's number from state.pr, or null when there is none. A number saved as text counts too.
function prNumber(state) {
  const saved = state?.pr?.number;
  const number = typeof saved === 'string' && /^\d+$/.test(saved) ? Number(saved) : saved;

  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

// A /blue command with the task's key, the name of its .blue/ folder, which is how BLUE finds a task from any
// worktree. A task that got its ticket at ship keeps its slug folder, so the ticket id wouldn't find it. A
// bare command takes the current branch's task.
const blueCommand = (command, key) => (typeof key === 'string' && key ? `${command} ${key}` : command);

export function worktreePaths(porcelain) {
  return porcelain
    .split('\n')
    .filter((line) => line.startsWith('worktree '))
    .map((line) => line.slice('worktree '.length));
}

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

function loadTask(tree, key) {
  const dir = join(tree, '.blue', key);
  let state;

  try {
    state = readJson(join(dir, 'state.json'));
  } catch (error) {
    return { key, dir, tree, error: `can't read state.json: ${error.message}` };
  }

  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    return { key, dir, tree, error: "can't read state.json: it isn't a JSON object" };
  }

  const graphPath = join(dir, 'tasks.json');
  if (!existsSync(graphPath)) return { key, dir, tree, state, graph: null };

  try {
    return { key, dir, tree, state, graph: readJson(graphPath) };
  } catch (error) {
    return { key, dir, tree, state, graph: null, graphError: `can't read tasks.json: ${error.message}` };
  }
}

// Every task in every worktree's .blue/. A folder without a state.json isn't a task yet, and a state.json
// that can't be read becomes an entry with an error, so one broken file doesn't hide the others.
export function loadTasks(trees) {
  return trees.flatMap((tree) => {
    const root = join(tree, '.blue');
    let entries;

    try {
      entries = readdirSync(root, { withFileTypes: true });
    } catch {
      return []; // no .blue here, or a worktree whose folder is gone
    }

    return entries
      .filter((entry) => entry.isDirectory() && existsSync(join(root, entry.name, 'state.json')))
      .map((entry) => entry.name)
      .sort()
      .map((key) => loadTask(tree, key));
  });
}

// A BLUE key, ticket id or branch, in any case. #1640 also names GitHub issue 1640's task, keyed gh-1640.
function matchesKey(task, key) {
  const wanted = [key.toLowerCase(), key.replace(/^#(\d+)$/, 'gh-$1').toLowerCase()];

  return [task.key, task.state?.key, task.state?.source?.id, task.state?.branch].some(
    (name) => (typeof name === 'string' || typeof name === 'number') && wanted.includes(String(name).toLowerCase()),
  );
}

// When two worktrees hold a match, this worktree's wins, as it does for the other /blue commands.
const pick = (tasks, tree) => tasks.find((task) => task.tree === tree) ?? tasks[0];

// BLUE's own rule (blue-factory, "Every command starts here"): a key names the task; without one,
// it's the task whose branch is the current branch.
export function resolveTarget(tasks, { key, branch, tree }) {
  if (key) {
    const task = pick(
      tasks.filter((candidate) => matchesKey(candidate, key)),
      tree,
    );

    return task ? { view: 'detail', task } : { view: 'unknown', key };
  }

  const task = branch
    ? pick(
        tasks.filter((candidate) => candidate.state?.branch === branch),
        tree,
      )
    : undefined;
  if (task) return { view: 'detail', task };

  return { view: 'list', note: branch ? `No BLUE task on branch ${branch}.` : 'No BLUE task here: HEAD is detached.' };
}

// skills.<phase> is a list of skill names, or an object of task id → list; the object form is counted.
export function skillsSummary(state) {
  const phases = Object.entries(state?.skills ?? {}).filter(([, value]) => value && typeof value === 'object');

  const summarise = (value) => {
    if (Array.isArray(value)) return value.join(', ');
    const counts = new Map();

    for (const list of Object.values(value)) {
      for (const name of Array.isArray(list) ? list : []) counts.set(name, (counts.get(name) ?? 0) + 1);
    }

    return [...counts]
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => (count > 1 ? `${name} ×${count}` : name))
      .join(', ');
  };

  if (phases.length === 1) return summarise(phases[0][1]);

  return phases.map(([phase, value]) => `${phase}: ${summarise(value)}`).join(' · ');
}

// The worktree holding dir: the longest worktree path that contains it, since worktrees can nest.
function currentTree(trees, dir) {
  let real = dir;

  try {
    real = realpathSync(dir);
  } catch {
    // a folder that can't be resolved is compared as given
  }

  return trees
    .filter((tree) => real === tree || real.startsWith(tree.endsWith(sep) ? tree : `${tree}${sep}`))
    .sort((a, b) => b.length - a.length)[0];
}

// Where a task lives: relative to the main checkout, or from the home folder for a worktree outside it.
function placeOf(tree, main) {
  if (!tree || tree === main) return 'main checkout';
  const inside = main ? relative(main, tree) : '';
  if (inside && !inside.startsWith('..') && !isAbsolute(inside)) return inside;
  const home = homedir();

  return tree.startsWith(`${home}${sep}`) ? `~${tree.slice(home.length)}` : tree;
}

const inPlace = (place) => (place === 'main checkout' ? 'in the main checkout' : `in ${place}`);

// The STAGES index the task has reached, or STAGES.length once a release has taken it to production.
function stageIndex(state, delivery) {
  if (delivery.merged || state.phase === 'done') return delivery.release ? STAGES.length : PROD_STAGE;
  if (prNumber(state)) return PR_STAGE;

  return Math.max(0, PHASES.indexOf(state.phase));
}

// The mark for a stage behind the task: ✓, or ~ for a phase /blue:ship adopted without running it
// (blue-ship step 0a).
const passMark = (state, phase) => (phase && state.gates?.[phase]?.status === 'adopted' ? '~' : '✓');

// The process lane over the BLUE lane, the current stage marked ▶ with an arrow under it. Stages after
// merge have no BLUE phase, so their marks go on the process lane. The script doesn't look up deploys, so
// staging shows ?.
export function renderLanes(state, delivery = OFFLINE) {
  const at = stageIndex(state, delivery);
  const number = prNumber(state);

  const mark = (label, index) => {
    if (index === STAGING_STAGE && at >= PROD_STAGE) return `${label} ?`;
    if (index < at) return `${label} ${passMark(state, STAGES[index][1])}`;

    return index === at ? `▶ ${label}` : label;
  };

  const process = STAGES.map(([stage, phase], index) => (phase ? stage : mark(stage, index)));
  const flow = STAGES.map(([, phase], index) => {
    if (!phase) return '';

    return mark(index === PR_STAGE && number ? `PR #${number}` : phase, index);
  });
  const widths = process.map((cell, index) => Math.max(length(cell), length(flow[index])));
  const lane = (name, cells) => (pad(name, 9) + cells.map((cell, index) => pad(cell, widths[index])).join('  ')).trimEnd();
  const lines = [lane('process', process), lane('BLUE', flow)];

  // An arrow under the current stage. After the merge it points at prod: the release that has the change,
  // or what prod waits for.
  const pointAt = Math.min(at, PROD_STAGE);
  const column = 9 + widths.slice(0, pointAt).reduce((sum, width) => sum + width + 2, 0);
  let label = 'you are here';

  if (at === STAGES.length) label = delivery.release;
  else if (at === PROD_STAGE) label = delivery.release === undefined ? 'release unknown until you fetch' : 'waiting for a release tag';

  lines.push(
    column + 2 + length(label) <= WIDTH
      ? `${' '.repeat(column)}▲ ${label}`
      : `${' '.repeat(Math.max(0, column - length(label) - 1))}${label} ▲`,
  );

  return lines;
}

// The BLUE lane on one line, for the list.
function shortStrip(state, delivery) {
  const number = prNumber(state);
  const steps = [...PHASES, number ? `PR #${number}` : 'PR', 'merge', 'prod'];
  const at = stageIndex(state, delivery);
  const current = at <= PR_STAGE ? at : at === STAGES.length ? steps.length : steps.length - 1;

  return steps
    .map((step, index) => {
      if (index < current) return `${step} ${passMark(state, PHASES[index])}`;

      return index === current ? `▶ ${step}` : step;
    })
    .join(' ─ ');
}

const openEscalation = (state) =>
  (Array.isArray(state.escalations) ? state.escalations : []).find((entry) => entry && !entry.resolved);

const joinAnd = (items) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : items[0]);

// The next step for a PR GitHub gave no data on, by the reason why.
function noLiveStep(number, reason) {
  if (reason === 'missing') return `GitHub has no PR #${number}: check pr.number in state.json`;
  if (reason === 'refused') return `gh's token can't read PR #${number}: check gh auth status`;
  if (reason === 'signed-out') return 'run gh auth login, then run again for CI and reviews';
  if (reason === 'no-gh') return 'install the GitHub CLI (gh), then run again for CI and reviews';

  return `PR #${number} is open; ${reason === 'offline' ? 'run without --offline' : 'run again'} for CI and reviews`;
}

// GitHub's merge verdict decides whether the PR can merge. The view only says what holds it back.
function mergeStep(number, { mergeState, checks }) {
  if (MERGE_READY.has(mergeState)) {
    return checks.red.length > 0 ? `merge PR #${number}: its red checks are red on main too` : `merge PR #${number}`;
  }

  if (mergeState === 'BEHIND') return `run gh pr update-branch ${number}: GitHub requires the branch to be up to date with main`;

  // Right after a push, GitHub blocks the merge until the required checks report, while only apps such as
  // CodeRabbit may have reported.
  if (mergeState === 'BLOCKED') {
    return checks.fromWorkflows === 0 ? 'wait for CI to start' : `open PR #${number} on GitHub to see what blocks the merge`;
  }

  return `wait for GitHub to check whether PR #${number} can merge`;
}

// The work comes first, for babysit-pr: red checks that aren't red on main too, open threads, merge
// conflicts and requested changes. Then the waits, then GitHub's merge verdict.
function prStep(number, delivery) {
  const { live } = delivery;
  if (!live) return noLiveStep(number, delivery.reason);
  if (live.state === 'CLOSED') return `PR #${number} was closed without merging`;

  const { checks, threads } = live;
  const fix = checks.red.filter((check) => !check.onMain).length;
  const todo = [
    fix > 0 && `fix ${plural(fix, 'red check')}`,
    threads.open > 0 && `answer ${plural(threads.open, 'open thread')}`,
    live.mergeState === 'DIRTY' && 'resolve the merge conflicts',
    live.review === 'CHANGES_REQUESTED' && 'address the requested changes',
  ].filter(Boolean);

  if (todo.length > 0) {
    const hint = fix > 0 && live.behind > 0 ? ` (${plural(live.behind, 'commit')} behind main: merging main may fix it)` : '';

    return `/blue:babysit-pr ${number} to ${joinAnd(todo)}${hint}`;
  }

  if (live.draft) return `mark PR #${number} ready for review`;
  if (checks.running > 0) return `wait for ${plural(checks.running, 'running check')}`;

  // Past the first 100 checks, GitHub's rollup state speaks for the ones this view didn't read.
  if ((!checks.complete && live.ci !== 'SUCCESS') || threads.more) {
    return `check PR #${number} on GitHub: it has more checks or threads than this view reads`;
  }

  if (live.review === 'REVIEW_REQUIRED') return 'wait for an approving review';

  return mergeStep(number, live);
}

// key is the task's .blue/ folder name, for the commands the step names.
export function nextStep(state, delivery = OFFLINE, key = state.key) {
  // Once the PR has merged, an escalation about getting it there no longer applies. blue-ship's re-ship
  // (step 5) closes the task out: it moves the ticket as BLUE's config says and sets phase done.
  if (delivery.merged || state.phase === 'done') {
    if (state.phase !== 'done') return `${blueCommand('/blue:ship', key)} to close out the merged task`;
    if (delivery.release) return `nothing: in production with ${delivery.release}`;

    return delivery.release === undefined
      ? 'merged: fetch origin to see which release has it'
      : 'wait for a release tag to take it to production';
  }

  const escalation = openEscalation(state);
  if (escalation) return `blocked: ${escalation.what ?? 'see escalations in state.json'}`;
  if (state.status === 'blocked') return `blocked: ${state.checkpoint?.note ?? 'see state.json'}`;

  const number = prNumber(state);
  if (number) return prStep(number, delivery);

  if (state.phase === 'plan' && state.status === 'awaiting_approval') {
    return `approve the plan: reply "approve" or run ${blueCommand('/blue:code', key)}, or say what to change`;
  }

  const at = state.checkpoint?.step ? ` · at ${state.checkpoint.step}` : '';
  if (state.phase === 'code') return `${blueCommand('/blue:code', key)}${at}`;

  if (state.phase === 'ship') {
    const ship = blueCommand('/blue:ship', key);

    return state.gates?.ship?.status === 'pass' ? `${ship} to commit, push and open the PR` : `${ship}${at}`;
  }

  if (state.phase === 'start' && state.gates?.start?.status !== 'pass') return blueCommand('/blue:start', key);

  return blueCommand('/blue:plan', key);
}

// The prefix, then the text wrapped so that its later lines hang under its first.
function hang(prefix, text, maxLines = 2) {
  const width = length(prefix);
  const [first = '', ...rest] = wrap(text, WIDTH - width, maxLines);

  return [`${prefix}${first}`.trimEnd(), ...rest.map((line) => `${' '.repeat(width)}${line}`)];
}

const labelled = (label, text, maxLines) => hang(pad(label, 12), text, maxLines);

const phaseRow = (label, mark, at, text) => hang(`${pad(label, 8)}${pad(mark, 3)}${pad(when(at), 13)}`, text);

function gateRows(state) {
  return PHASES.flatMap((phase) => {
    const gate = state.gates?.[phase] ?? {};

    return phaseRow(phase, GATE_MARKS[gate.status ?? 'pending'] ?? '?', gate.at, gate.evidence);
  });
}

const indent = (line) => `${' '.repeat(24)}${line}`;

const behindMain = (behind) => {
  if (!Number.isInteger(behind)) return '';

  return behind === 0 ? 'up to date with main' : `${plural(behind, 'commit')} behind main`;
};

// The PR's labels: GitHub's when the view has them, else the ones saved in state, as a list or one label.
function prLabels(pr, live) {
  if (live) return live.labels;
  if (Array.isArray(pr.labels)) return pr.labels.filter((label) => typeof label === 'string');

  return typeof pr.label === 'string' ? [pr.label] : [];
}

// The PR's row: CI and threads, then the review, mergeable and how far behind main, then the red checks.
function prRows(state, delivery) {
  const { pr } = state;
  const { live } = delivery;
  const labels = prLabels(pr, live).join(' ');
  const reviewers = Array.isArray(pr.reviewers) && pr.reviewers.length > 0 ? plural(pr.reviewers.length, 'reviewer') : '';
  const row = (mark, ...parts) =>
    phaseRow('PR', mark, pr.openedAt, [`#${prNumber(state)}`, labels, reviewers, ...parts].filter(Boolean).join(' · '));

  if (delivery.merged) return row('✓', delivery.mergeSha ? `merged as ${delivery.mergeSha.slice(0, 9)}` : 'merged');
  if (!live) return row('▶', `CI ? (${NO_LIVE[delivery.reason]})`);
  if (live.state === 'CLOSED') return row('✗', 'closed without merging');

  const { checks, threads } = live;
  const ci = [
    `CI ${checks.green}/${checks.total} green`,
    checks.running > 0 && `${checks.running} running`,
    checks.red.length > 0 && `${checks.red.length} red`,
  ]
    .filter(Boolean)
    .join(', ');
  const open = threads.more ? `${threads.open}+ open threads` : plural(threads.open, 'open thread');
  const standing = [live.draft && 'draft', REVIEW[live.review], MERGE_STATE[live.mergeState], behindMain(live.behind)]
    .filter(Boolean)
    .join(' · ');
  const red = checks.red.map((check) => (check.onMain ? `${check.name} (also red on main)` : check.name)).join(', ');

  return [
    ...row('▶', `${ci}${checks.complete ? '' : ' (first 100 read)'}`, open),
    ...(standing ? [indent(standing)] : []),
    ...(red ? wrap(`red: ${red}`, WIDTH - 24, 3).map(indent) : []),
  ];
}

// The plan hash of the files on disk now, or null when one of them is missing.
function currentPlanHash(dir) {
  try {
    return planHashOf(dir);
  } catch {
    return null;
  }
}

function approvalText(task) {
  // blue-ship step 0a adopts work built outside BLUE: no plan was approved before the code.
  if (task.state.adopted === true) return 'none: built outside BLUE and adopted at ship';

  const plan = task.state.approvals?.plan;
  if (!plan || typeof plan !== 'object') return 'not asked yet';

  const at = when(plan.at);
  // blue-plan saves pendingHash while it asks; a state may or may not also say status: pending.
  const status = plan.status ?? (plan.pendingHash ? 'pending' : undefined);
  const pending = status === 'pending';
  const who = {
    approved: plan.previousHash ? `approved again after a plan change${at ? `, ${at}` : ''}` : `approved ${at}`.trim(),
    auto: plan.previousHash ? 'auto-approved again after BLUE changed the plan' : 'auto-approved: nobody reviewed it',
    pending: 'waiting for your approval',
  }[status] ?? `approval ${status ?? 'not recorded'}`;
  const recorded = pending ? plan.pendingHash : plan.hash;
  if (!recorded) return who;

  const current = currentPlanHash(task.dir);
  if (current === null) return `${who} · plan files missing`;
  if (current === recorded) return `${who} · plan files still match${pending ? ' what you were shown' : ''}`;
  if (pending) return `${who} · plan files changed since you were shown them`;

  // An autonomous run re-approves the plan changes BLUE makes itself at the code gate (blue-factory, Approvals).
  return `${who} · plan files ${task.state.run?.autonomous ? 'changed: BLUE re-approves at the code gate' : 'changed since: needs your approval again'}`;
}

// How a task is tested: prose has nothing to run, migrations get no tests (AGENTS.md rule 5).
function testStyle(entry) {
  const files = Array.isArray(entry.files) ? entry.files.filter((file) => typeof file === 'string') : [];
  if (files.length > 0 && files.every(isProseFile)) return 'prose';
  if (files.some((file) => file.includes('/migrations/'))) return 'migration';

  return entry.tdd ? 'test-first' : 'no test-first';
}

function taskTable(task) {
  if (task.graphError) return [cut(`tasks   ${task.graphError}`, WIDTH)];

  const entries = (Array.isArray(task.graph?.tasks) ? task.graph.tasks : [])
    .filter((entry) => entry && typeof entry === 'object' && entry.id)
    .map((entry) => ({ ...entry, dependsOn: Array.isArray(entry.dependsOn) ? entry.dependsOn : [] }));
  if (entries.length === 0) return [task.graph ? 'tasks   tasks.json lists none' : 'tasks   no task graph yet'];

  const { waves } = planWaves(new Map(entries.map((entry) => [entry.id, entry])));
  const waveOf = new Map(waves.flatMap((ids, index) => ids.map((id) => [id, index + 1])));
  const order = (entry) => waveOf.get(entry.id) ?? Number.MAX_SAFE_INTEGER;
  const rows = entries
    .sort((a, b) => order(a) - order(b) || String(a.id).localeCompare(String(b.id), undefined, { numeric: true }))
    .map((entry) => {
      const progress = task.state.tasks?.[entry.id] ?? {};
      const tries = Number(progress.attempts) > 1 ? String(progress.attempts) : '';
      const values = [String(waveOf.get(entry.id) ?? '?'), String(entry.id), String(entry.workstream ?? ''), testStyle(entry), tries];
      const cells = TASK_COLUMNS.map(([, width], index) => pad(values[index], width)).join('');

      return `${' '.repeat(8)}${cells}${TASK_MARKS[progress.status] ?? '·'} ${cut(String(entry.title ?? ''), WIDTH - TITLE_COLUMN - 2)}`;
    });

  return [`${pad('tasks', 8)}${TASK_COLUMNS.map(([name, width]) => pad(name, width)).join('')}title`, ...rows];
}

export function renderDetail(task, { main, delivery = OFFLINE } = {}) {
  const place = placeOf(task.tree, main);
  if (task.error) return [cut(`BLUE · ${task.key} · ${task.error}`, WIDTH), inPlace(place)].join('\n');

  const { state } = task;
  const title = titleOf(task);
  const skills = skillsSummary(state);
  const skipped = (Array.isArray(state.skipped) ? state.skipped : [])
    .map((entry) => entry?.what)
    .filter(Boolean)
    .join(', ');
  const checkpoint = [state.checkpoint?.phase, state.checkpoint?.step, state.checkpoint?.note].filter(Boolean).join(' · ');

  return [
    cut(`BLUE · ${idOf(task)}${title ? ` · ${title}` : ''}`, WIDTH),
    cut(`${state.branch ?? '(no branch)'} · ${place}`, WIDTH),
    '',
    ...renderLanes(state, delivery),
    '',
    ...gateRows(state),
    ...(prNumber(state) ? prRows(state, delivery) : []),
    '',
    ...labelled('approval', approvalText(task)),
    ...(skills ? labelled('skills', skills) : []),
    ...(skipped ? labelled('skipped', skipped) : []),
    '',
    ...taskTable(task),
    '',
    ...labelled('next', nextStep(state, delivery, task.key), 3),
    ...(checkpoint ? labelled('checkpoint', checkpoint, 3) : []),
  ].join('\n');
}

const updated = (task) => {
  const time = Date.parse(task.state.updatedAt ?? '');

  return Number.isNaN(time) ? 0 : time;
};

// Tasks in progress, most recently updated first, then the ones that can't be read, then a count of the
// done ones. deliveries maps a task to what the view knows beyond its state.
export function renderList(tasks, { main, deliveries = new Map() } = {}) {
  const readable = tasks.filter((task) => !task.error);
  const active = readable.filter((task) => task.state.phase !== 'done').sort((a, b) => updated(b) - updated(a));
  const done = readable.length - active.length;
  const lines = [`BLUE · ${plural(active.length, 'task')} in progress`];

  for (const task of active) {
    const delivery = deliveries.get(task) ?? OFFLINE;
    const title = titleOf(task);

    lines.push(
      '',
      cut(title ? `${idOf(task)}  ${title}` : idOf(task), WIDTH),
      cut(`  ${shortStrip(task.state, delivery)}`, WIDTH),
      ...hang('  next: ', nextStep(task.state, delivery, task.key), 3),
      `  ${inPlace(placeOf(task.tree, main))}`,
    );
  }

  for (const task of tasks.filter((entry) => entry.error)) {
    lines.push('', cut(`${task.key}  ${task.error}`, WIDTH), `  ${inPlace(placeOf(task.tree, main))}`);
  }

  if (done > 0) lines.push('', `${plural(done, 'done task')} not listed.`);

  return lines.join('\n');
}

function lineStage(state) {
  const number = prNumber(state);
  if (state.phase === 'done') return 'merged';
  if (number) return `PR #${number}`;
  if (state.phase === 'code' && state.checkpoint?.step) return `code ${state.checkpoint.step}`;

  return state.phase ?? 'start';
}

function lineNext(state) {
  if (state.phase === 'done') return '';
  const escalation = openEscalation(state);
  if (escalation) return `blocked: ${escalation.what ?? 'see state.json'}`;
  if (state.status === 'blocked') return 'blocked';
  if (prNumber(state)) return 'in review';
  if (state.phase === 'plan' && state.status === 'awaiting_approval') return 'approve the plan';
  if (state.phase === 'code' || state.phase === 'ship') return `/blue:${state.phase}`;

  return state.phase === 'start' && state.gates?.start?.status !== 'pass' ? '/blue:start' : '/blue:plan';
}

// The task comes from its branch, so it always has a readable state. Text saved over several lines, such
// as an escalation's, is joined: the status line has one.
function renderLine(task, columns) {
  const text = [`BLUE ${idOf(task)}`, lineStage(task.state), lineNext(task.state)]
    .filter(Boolean)
    .join(' · ')
    .replace(/\s+/g, ' ');

  return columns > 0 ? cut(text, columns) : text;
}

// The folder Claude Code's status line JSON names (workspace.current_dir, else cwd), else fallback.
function sessionDir(input, fallback) {
  try {
    const json = JSON.parse(input);
    const dir = json?.workspace?.current_dir || json?.cwd;
    if (typeof dir === 'string' && dir) return dir;
  } catch {
    // no JSON on stdin: run by hand
  }

  return fallback;
}

// A non-zero exit or an error message would blank Claude Code's status line, so any failure prints nothing.
function statusLine(io) {
  try {
    const dir = sessionDir(io.stdin(), io.cwd);
    const trees = worktreePaths(io.git(['worktree', 'list', '--porcelain'], dir));
    const target = resolveTarget(loadTasks(trees), {
      branch: io.git(['branch', '--show-current'], dir),
      tree: currentTree(trees, dir),
    });

    return target.view === 'detail' ? renderLine(target.task, io.columns) : '';
  } catch {
    return '';
  }
}

// One GraphQL query for every PR in the view: its state, GitHub's merge verdict, review, threads and
// head-commit checks with their rollup state, how far its branch is behind main, and main's head checks to
// compare its red checks with.
function liveQuery(tasks) {
  const parts = new Map();

  for (const { state } of tasks) {
    const number = prNumber(state);
    const compare =
      typeof state.branch === 'string' && state.branch
        ? ` b${number}: ref(qualifiedName:"refs/heads/main"){compare(headRef:${JSON.stringify(state.branch)}){behindBy}}`
        : '';

    parts.set(
      number,
      `p${number}: pullRequest(number:${number}){${PR_FIELDS}}${compare}`,
    );
  }

  return `query($owner:String!,$repo:String!){repository(owner:$owner,name:$repo){main: ref(qualifiedName:"refs/heads/main"){target{... on Commit{statusCheckRollup{${CHECKS}}}}} ${[...parts.values()].join(' ')}}}`;
}

// A check run, or a commit status from an older integration. id tells checks apart across commits: a check
// run's workflow and name, since two workflows can name a job alike (ci.yml and deploy.yml both have
// "Terraform Plan (development)"). run orders the runs of one check; GitHub numbers them as it makes them.
function checkResult(node) {
  if (node?.__typename === 'StatusContext') {
    return { name: node.context, id: node.context, result: RED.has(node.state) ? 'red' : node.state === 'SUCCESS' ? 'green' : 'running' };
  }

  const workflow = node?.checkSuite?.workflowRun?.workflow?.name;
  const check = { name: node?.name, id: workflow ? `${workflow} / ${node?.name}` : node?.name, run: node?.databaseId ?? 0, workflow: Boolean(workflow) };
  if (node?.status && node.status !== 'COMPLETED') return { ...check, result: 'running' };

  return { ...check, result: RED.has(node?.conclusion) ? 'red' : 'green' };
}

// The newest run of each check. A commit keeps every run, so a run that failed or was cancelled and then
// ran again (a workflow on each review, a re-run) would otherwise count as red. A status has one entry per
// context already.
function newestRuns(checks) {
  const newest = new Map();

  for (const check of checks) {
    const seen = newest.get(check.id);
    if (!seen || (check.run ?? 0) >= (seen.run ?? 0)) newest.set(check.id, check);
  }

  return [...newest.values()];
}

const contextsOf = (rollup) => ({ total: rollup?.contexts?.totalCount ?? 0, nodes: rollup?.contexts?.nodes ?? [] });

// The ids of the checks that are red on a commit, from its statusCheckRollup.
export function redCheckIds(rollup) {
  return new Set(
    newestRuns(contextsOf(rollup).nodes.map(checkResult))
      .filter((check) => check.result === 'red')
      .map((check) => check.id),
  );
}

export function readPr(node, compare, mainRed) {
  const rollup = node.commits?.nodes?.[0]?.commit?.statusCheckRollup;
  const contexts = contextsOf(rollup);
  const checks = newestRuns(contexts.nodes.map(checkResult));
  const threads = node.reviewThreads?.nodes ?? [];

  return {
    state: node.state,
    draft: node.isDraft === true,
    mergeState: node.mergeStateStatus,
    review: node.reviewDecision,
    labels: (node.labels?.nodes ?? []).map((label) => label?.name).filter(Boolean),
    approvals: (node.latestOpinionatedReviews?.nodes ?? []).filter((review) => review?.state === 'APPROVED').length,
    mergeSha: node.mergeCommit?.oid ?? null,
    ci: rollup?.state ?? null,
    checks: {
      total: checks.length,
      complete: contexts.nodes.length >= contexts.total,
      fromWorkflows: checks.filter((check) => check.workflow).length,
      green: checks.filter((check) => check.result === 'green').length,
      running: checks.filter((check) => check.result === 'running').length,
      red: checks.filter((check) => check.result === 'red').map((check) => ({ name: check.name, id: check.id, onMain: mainRed.has(check.id) })),
    },
    threads: {
      open: threads.filter((thread) => !thread?.isResolved).length,
      more: (node.reviewThreads?.totalCount ?? 0) > threads.length,
    },
    behind: compare?.compare?.behindBy ?? null,
  };
}

// Why GitHub left a PR's alias empty, from the error on that alias: no such PR, or gh's token can't read it.
function aliasReason(errors, alias) {
  const error = errors.find((each) => Array.isArray(each?.path) && each.path[0] === 'repository' && each.path[1] === alias);
  if (!error || error.type === 'NOT_FOUND') return 'missing';

  return REFUSED.has(error.type) ? 'refused' : 'unreachable';
}

// Live data per PR number, and why GitHub gave none for the others. mainRed holds the ids of the checks red
// on main's head commit; a check main doesn't run isn't in it, so it gets no label.
function readLive(response) {
  const errors = Array.isArray(response?.errors) ? response.errors : [];
  const repository = response?.data?.repository;

  if (!repository) {
    const refused = errors.some((error) => REFUSED.has(error?.type));

    throw new BlueStatusError(`GitHub answered without repository data${errors[0]?.message ? `: ${errors[0].message}` : ''}`, {
      reason: refused ? 'refused' : 'unreachable',
    });
  }

  const mainRed = redCheckIds(repository.main?.target?.statusCheckRollup);
  const prs = new Map();
  const reasons = new Map();

  for (const [alias, node] of Object.entries(repository)) {
    const number = /^p(\d+)$/.exec(alias)?.[1];
    if (!number) continue;

    if (node) prs.set(Number(number), readPr(node, repository[`b${number}`], mainRed));
    else reasons.set(Number(number), aliasReason(errors, alias));
  }

  return { prs, reasons };
}

// Offline, a merged PR is a commit on origin/main whose title ends in (#<n>) (a squash merge) or starts
// with "Merge pull request #<n> " (a merge commit). One walk of origin/main covers every number (git ORs
// the --grep patterns). Each number maps to its newest such commit, or null when there is none or git
// can't tell.
function findMerges(io, numbers) {
  const merges = new Map(numbers.map((number) => [number, null]));
  if (numbers.length === 0) return merges;

  let log;

  try {
    log = io.git(['log', 'origin/main', '--fixed-strings', ...numbers.map((number) => `--grep=#${number}`), '--format=%H %s']);
  } catch (error) {
    if (error instanceof BlueStatusError) return merges;
    throw error;
  }

  for (const line of log.split('\n')) {
    const space = line.indexOf(' ');
    if (space <= 0) continue;
    const subject = line.slice(space + 1);

    for (const number of numbers) {
      if (merges.get(number) === null && (subject.endsWith(`(#${number})`) || subject.startsWith(`Merge pull request #${number} `))) {
        merges.set(number, line.slice(0, space));
      }
    }
  }

  return merges;
}

// The first release-v* tag that contains the commit: null when none does, undefined when git can't say
// (a merge this clone hasn't fetched).
function firstRelease(io, sha) {
  try {
    // --no-column: a column.ui setting would otherwise put several tags on one line.
    return io.git(['tag', '--contains', sha, '--list', 'release-v*', '--sort=v:refname', '--no-column']).split('\n').find(Boolean) ?? null;
  } catch (error) {
    if (error instanceof BlueStatusError) return undefined;
    throw error;
  }
}

// Why gh gave no data: the reason the error carries (a refused or expired token), else gh isn't installed,
// isn't signed in (gh exits 4), or GitHub didn't answer.
function ghFailure(error) {
  if (error.reason) return error.reason;
  if (error.cause?.code === 'ENOENT') return 'no-gh';

  return error.cause?.status === 4 ? 'signed-out' : 'unreachable';
}

// What the view knows beyond the saved state of each task with a PR: live data from one GitHub call (none
// offline), whether the PR merged, and the release that took the merge to production.
function deliver(tasks, offline, io) {
  const withPr = tasks.filter((task) => !task.error && prNumber(task.state));
  const deliveries = new Map();
  if (withPr.length === 0) return deliveries;

  let live = null;
  let reason = 'offline';

  if (!offline) {
    try {
      live = readLive(io.gh(liveQuery(withPr)));
    } catch (error) {
      if (!(error instanceof BlueStatusError)) throw error;
      reason = ghFailure(error);
    }
  }

  const numbers = withPr.map((task) => prNumber(task.state));
  const merges = findMerges(io, numbers.filter((number) => !live?.prs.get(number)));

  for (const [index, task] of withPr.entries()) {
    const number = numbers[index];
    const pr = live?.prs.get(number) ?? null;
    const mergeSha = pr ? (pr.state === 'MERGED' ? pr.mergeSha : null) : merges.get(number);
    // blue-ship marks a task done once GitHub says its PR merged, so a done task is merged even before
    // this clone has fetched the merge commit. Its release is then unknown.
    const merged = pr ? pr.state === 'MERGED' : Boolean(mergeSha) || task.state.phase === 'done';

    deliveries.set(task, {
      live: pr,
      reason: pr ? null : (live?.reasons.get(number) ?? (live ? 'missing' : reason)),
      merged,
      mergeSha,
      release: !merged ? null : mergeSha ? firstRelease(io, mergeSha) : undefined,
    });
  }

  return deliveries;
}

function parseArgs(argv) {
  const flags = argv.filter((arg) => arg.startsWith('--'));
  const words = argv.filter((arg) => !arg.startsWith('--'));
  // --line never gets here: status() answers it first.
  if (flags.some((flag) => flag !== '--offline') || words.length > 1) return null;

  const [word] = words;
  const all = word?.toLowerCase() === 'all';

  return { all, key: all ? undefined : word, offline: flags.includes('--offline') };
}

function unknownKey(key, tasks) {
  const known = tasks.length > 0 ? `Known tasks: ${tasks.map(idOf).join(', ')}` : 'No worktree has a BLUE task.';

  return `No BLUE task matches "${key}".\n${known}`;
}

// io carries every side effect: the folder, stdin, the terminal width, and git as a function, so tests
// pass stubs.
export function status(argv, io) {
  if (argv.includes('--line')) return { text: statusLine(io), code: 0 };

  const args = parseArgs(argv);
  if (!args) return { text: USAGE, code: 2 };

  const trees = worktreePaths(io.git(['worktree', 'list', '--porcelain']));
  const tasks = loadTasks(trees);
  const target = args.all
    ? { view: 'list' }
    : resolveTarget(tasks, {
        key: args.key,
        branch: args.key ? undefined : io.git(['branch', '--show-current']),
        tree: currentTree(trees, io.cwd),
      });

  if (target.view === 'unknown') return { text: unknownKey(target.key, tasks), code: 1 };

  const main = trees[0];

  if (target.view === 'detail') {
    const delivery = deliver([target.task], args.offline, io).get(target.task);

    return { text: renderDetail(target.task, { main, delivery }), code: 0 };
  }

  // The list hides done tasks, so their PRs aren't asked about.
  const active = tasks.filter((task) => !task.error && task.state.phase !== 'done');
  const list = renderList(tasks, { main, deliveries: deliver(active, args.offline, io) });

  return { text: [target.note, list].filter(Boolean).join('\n\n'), code: 0 };
}

function run(command, args, cwd) {
  try {
    return execFileSync(command, args, {
      cwd,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 15_000,
    }).trim();
  } catch (error) {
    throw new BlueStatusError(`${command} ${args.join(' ')} failed: ${error.stderr?.trim() || error.message}`, { cause: error });
  }
}

// A terminal has nothing to read, and reading it would wait for input.
// isatty leaves fd 0 as it is. Touching process.stdin would make a pipe non-blocking, and the read would
// then fail if Claude Code hasn't closed stdin yet.
function readStdin() {
  if (isatty(0)) return '';

  try {
    return readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

// gh colours its JSON when CLICOLOR_FORCE or GH_FORCE_TTY asks for colour, and JSON.parse can't read that.
const GH_COLOUR = new Set(['CLICOLOR_FORCE', 'GH_FORCE_TTY']);

// gh fills {owner} and {repo} from this checkout's remote. It exits non-zero when GraphQL reports an
// error, such as a PR number that no longer resolves, but still prints the data it has.
function graphql(query, cwd) {
  let output;

  try {
    output = execFileSync('gh', ['api', 'graphql', '-F', 'owner={owner}', '-F', 'repo={repo}', '-f', `query=${query}`], {
      cwd,
      encoding: 'utf8',
      env: { ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !GH_COLOUR.has(name))), NO_COLOR: '1' },
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 10_000,
    });
  } catch (error) {
    // An expired or revoked token: gh prints GitHub's 401 body and "(HTTP 401)", and exits 1.
    if (/\(HTTP 401\)/.test(error.stderr ?? '')) {
      throw new BlueStatusError('gh api graphql failed: GitHub refused the token (HTTP 401)', { cause: error, reason: 'signed-out' });
    }

    output = error.stdout;
    if (!output) throw new BlueStatusError(`gh api graphql failed: ${error.stderr?.trim() || error.message}`, { cause: error });
  }

  try {
    return JSON.parse(output);
  } catch (error) {
    throw new BlueStatusError('gh api graphql printed something other than JSON', { cause: error });
  }
}

function realIo() {
  const cwd = process.cwd();

  return {
    cwd,
    columns: Number(process.env.COLUMNS) || 0,
    stdin: readStdin,
    git: (args, dir = cwd) => run('git', args, dir),
    gh: (query) => graphql(query, cwd),
  };
}

// Run as a script, not imported. Node resolves symlinks in the module's own URL but not in argv[1], so a
// path through a symlink (a status line command can be one) is compared by its real path.
function isMain() {
  try {
    return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false; // imported from node -e, where argv[1] is unset
  }
}

if (isMain()) {
  try {
    const { text, code } = status(process.argv.slice(2), realIo());

    if (text) process.stdout.write(`${text}\n`);
    process.exitCode = code;
  } catch (error) {
    if (!(error instanceof BlueStatusError)) throw error;
    process.stderr.write(`blue-status: ${error.message}\n`);
    process.exitCode = 2;
  }
}
