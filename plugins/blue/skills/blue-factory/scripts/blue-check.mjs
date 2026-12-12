#!/usr/bin/env node
// BLUE helper for the /blue commands (the blue plugin: skills/blue-factory).
//
// Usage:
//   node blue-check.mjs tasks <dir>   validate <dir>/tasks.json against <dir>/spec.md and print the waves
//   node blue-check.mjs plan-hash <dir>  plan hash over the bytes of spec.md, plan.md and tasks.json
//   node blue-check.mjs tree          fingerprint of the working tree's content, untracked files included
//   node blue-check.mjs snapshot <base>  identify both sides of the diff used for verification

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { isMain } from './is-main.mjs';
import { isProseFile } from './triage.mjs';

const WORKSTREAMS = ['backend', 'frontend', 'infra', 'integration', 'docs'];

const MAX_FILES_PER_TASK = 5;

class BlueCheckError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = 'BlueCheckError';
  }
}

export function specCriteria(specText) {
  return [...new Set(specText.match(/\bAC\d+\b/g) ?? [])].sort((a, b) => Number(a.slice(2)) - Number(b.slice(2)));
}

export function checkTasks(tasksDoc, specText) {
  const errors = [];
  const warnings = [];
  const tasks = tasksDoc?.tasks;

  if (!Array.isArray(tasks) || tasks.length === 0) {
    return { errors: ['tasks.json has no "tasks" array'], warnings, waves: [], criteria: [] };
  }

  const byId = new Map();

  for (const task of tasks) {
    if (typeof task?.id !== 'string' || !task.id.trim()) {
      errors.push(`a task has no id: ${JSON.stringify(task).slice(0, 60)}`);
      continue;
    }

    if (byId.has(task.id)) errors.push(`duplicate task id ${task.id}`);
    byId.set(task.id, task);

    if (typeof task.title !== 'string' || !task.title.trim()) errors.push(`${task.id}: no title`);
    if (!WORKSTREAMS.includes(task.workstream)) errors.push(`${task.id}: workstream must be one of ${WORKSTREAMS.join(', ')}`);
    if (!hasEntries(task.criteria)) errors.push(`${task.id}: no acceptance criteria ids`);
    if (task.dependsOn !== undefined && !stringList(task.dependsOn)) errors.push(`${task.id}: invalid dependsOn list`);
    // A prose-only task (Markdown, text, docs/) has nothing to run: review is its check.
    const proseOnly = hasEntries(task.files) && task.files.every(isProseFile);
    if (!proseOnly && !hasEntries(task.verify)) errors.push(`${task.id}: no verify command`);
    if (!hasEntries(task.files)) errors.push(`${task.id}: no files listed`);
    else if (task.files.length > MAX_FILES_PER_TASK) warnings.push(`${task.id}: ${task.files.length} files, consider splitting`);
  }

  for (const task of byId.values()) {
    for (const dep of dependencies(task)) {
      if (!byId.has(dep)) errors.push(`${task.id}: depends on unknown task ${dep}`);
    }
  }

  const criteria = specCriteria(specText);
  if (criteria.length === 0) errors.push('spec.md has no numbered acceptance criteria (AC1, AC2, …)');
  const covered = new Set(tasks.flatMap((task) => stringList(task?.criteria) ? task.criteria : []));

  for (const ac of criteria) {
    if (!covered.has(ac)) errors.push(`${ac} is not covered by any task`);
  }

  for (const ac of covered) {
    if (!criteria.includes(ac)) errors.push(`tasks reference ${ac}, which spec.md doesn't define`);
  }

  // A task that depends on itself is a cycle of one, so it lands in `stuck` too.
  const { waves, stuck } = planWaves(byId);
  if (stuck.length > 0) errors.push(`dependency cycle among ${stuck.join(', ')}`);

  return { errors, warnings, waves: errors.length === 0 ? waves : [], criteria };
}

const stringList = (value) => Array.isArray(value) && value.every((item) => typeof item === 'string' && item.trim());
const hasEntries = (value) => stringList(value) && value.length > 0;
const dependencies = (task) => stringList(task.dependsOn) ? task.dependsOn : [];

// Kahn's algorithm, one wave at a time: every task in a wave has all its dependencies in earlier waves.
// Unknown dependencies are reported by the caller and ignored here. blue-status.mjs reuses it.
export function planWaves(byId) {
  const remaining = new Map(
    [...byId.values()].map((task) => [task.id, new Set(dependencies(task).filter((dep) => byId.has(dep)))]),
  );
  const waves = [];

  while (remaining.size > 0) {
    const ready = [...remaining].filter(([, deps]) => deps.size === 0).map(([id]) => id);
    if (ready.length === 0) break;

    waves.push(ready);
    for (const id of ready) remaining.delete(id);
    for (const deps of remaining.values()) for (const id of ready) deps.delete(id);
  }

  return { waves, stuck: [...remaining.keys()] };
}

// Progress lives in state.json, so these three files stay byte-for-byte what the user approved.
export function planHash(specText, planText, tasksText) {
  return createHash('sha256')
    .update(specText)
    .update('\0')
    .update(planText)
    .update('\0')
    .update(tasksText)
    .digest('hex')
    .slice(0, 16);
}

// The plan hash of the task folder's files, as `plan-hash` prints it. blue-status.mjs reuses it, so both
// agree on which files make up the plan.
export function planHashOf(dir) {
  return planHash(readText(dir, 'spec.md'), readText(dir, 'plan.md'), readText(dir, 'tasks.json'));
}

// The tree object git would write for the working tree as it is, in a throwaway copy of the index:
// content only, so committing exactly the verified files keeps the same fingerprint.
function treeFingerprint() {
  const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  const git = (args, env) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8', env: { ...process.env, ...env } }).trim();
  const dir = mkdtempSync(join(tmpdir(), 'blue-check-'));
  const index = join(dir, 'index');

  try {
    const current = resolve(root, git(['rev-parse', '--git-path', 'index']));
    if (existsSync(current)) copyFileSync(current, index);
    git(['add', '--all'], { GIT_INDEX_FILE: index });

    return git(['write-tree'], { GIT_INDEX_FILE: index }).slice(0, 16);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function readText(dir, name) {
  const path = join(dir, name);

  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    throw new BlueCheckError(`cannot read ${path}`, { cause: error });
  }
}

function readTasks(dir) {
  try {
    return JSON.parse(readText(dir, 'tasks.json'));
  } catch (error) {
    if (error instanceof BlueCheckError) throw error;
    throw new BlueCheckError(`${join(dir, 'tasks.json')} is not valid JSON: ${error.message}`, { cause: error });
  }
}

function main([command, dir]) {
  const out = (line) => process.stdout.write(`${line}\n`);

  if (command === 'tree') {
    out(treeFingerprint());

    return 0;
  }

  if (command === 'snapshot' && dir) {
    // Pin the ref before finding the merge base. A fetch can move it without changing our tree.
    const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: 'pipe' }).trim();
    try {
      const baseSha = git('rev-parse', '--verify', '--end-of-options', `${dir}^{commit}`);
      const mergeBase = git('merge-base', baseSha, 'HEAD');
      out(JSON.stringify({ baseSha, mergeBase, tree: treeFingerprint() }));
      return 0;
    } catch (error) {
      throw new BlueCheckError(`cannot snapshot against ${dir}: ${error.message}`, { cause: error });
    }
  }

  if (!dir || !['tasks', 'plan-hash'].includes(command)) {
    out('usage: blue-check.mjs tasks <dir> | plan-hash <dir> | tree | snapshot <base>');

    return 2;
  }

  if (command === 'plan-hash') {
    out(planHashOf(dir));

    return 0;
  }

  const { errors, warnings, waves, criteria } = checkTasks(readTasks(dir), readText(dir, 'spec.md'));
  for (const line of errors) out(`error: ${line}`);
  for (const line of warnings) out(`warning: ${line}`);
  if (errors.length > 0) return 1;
  out(`ok: ${criteria.length} criteria covered, ${waves.flat().length} tasks in ${waves.length} waves`);
  waves.forEach((wave, index) => out(`wave ${index + 1}: ${wave.join(', ')}`));

  return 0;
}

if (isMain(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    if (!(error instanceof BlueCheckError)) throw error;
    process.stderr.write(`blue-check: ${error.message}\n`);
    process.exitCode = 2;
  }
}
