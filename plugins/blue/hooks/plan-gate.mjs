#!/usr/bin/env node
// PreToolUse hook (Claude Code edits, Codex apply_patch, Antigravity edit_file and write_file):
// hold BLUE's plan gate.
//
// The plan gate applies to the BLUE task whose .blue/<key>/state.json `branch` is the branch checked out
// where the file lives. Before the plan is approved, and once spec.md, plan.md or tasks.json no longer
// match the approved plan hash, it denies edits outside .blue/ (blue-factory Approvals). Ship, done and
// adopted tasks, files under .blue/, branches without a task, autonomous runs (for the hash) and a merge
// or rebase waiting on conflicts are never gated. Edits made through Bash/run_command (sed, redirects)
// don't pass through this hook: it is a guardrail for the edit tools, not a sandbox.
//
// It runs before every Edit and Write, so it spawns no git process: it reads HEAD and the git folder
// directly. Reads hook JSON on stdin and prints a permission decision as JSON.
// It fails open: any error exits 0 with no output, so a bug here never blocks work.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';

import { decisionJson, eventCwd, isMain, runHook } from './hook-io.mjs';

const APPROVED = new Set(['approved', 'auto']);
const UNGATED_PHASES = new Set(['ship', 'done']);

// A merge, rebase, cherry-pick or revert waiting on conflict resolution. blue-plan step 0 merges the base
// into a resumed branch and resolves conflicts before the plan is approved.
const IN_PROGRESS = ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'REBASE_HEAD', 'rebase-merge', 'rebase-apply'];

// The nearest folder at or above `start` holding `.git` (a folder in a checkout, a file in a linked worktree).
export function checkoutRoot(start) {
  let dir = start;
  while (!existsSync(dir)) dir = dirname(dir);

  for (;;) {
    if (existsSync(join(dir, '.git'))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

// The checkout's own git folder: `.git` itself, or the folder a linked worktree's `.git` file points to.
// HEAD and the merge and rebase markers live there, per worktree.
function gitDirOf(root) {
  const dotGit = join(root, '.git');
  if (statSync(dotGit).isDirectory()) return dotGit;
  const pointer = /^gitdir:\s*(.+)$/m.exec(readFileSync(dotGit, 'utf8'))?.[1].trim();

  return pointer ? resolve(root, pointer) : null;
}

// The checked-out branch, or '' on a detached HEAD.
function currentBranch(gitDir) {
  const head = readFileSync(join(gitDir, 'HEAD'), 'utf8').trim();

  return head.startsWith('ref: refs/heads/') ? head.slice('ref: refs/heads/'.length) : '';
}

// The task on `branch`: of the tasks naming it, one that isn't done, the most recently updated (a reused
// branch name can leave an old task behind). A state.json that doesn't parse is skipped, so it can't switch
// the gate off for the other tasks.
function taskForBranch(blueDir, branch) {
  const tasks = [];

  for (const entry of readdirSync(blueDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = join(blueDir, entry.name);

    try {
      const state = JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8'));
      if (state.branch === branch) tasks.push({ folder: entry.name, dir, state });
    } catch {
      // no state.json, or one that doesn't parse
    }
  }

  const live = tasks.filter((task) => task.state.phase !== 'done');
  const pool = live.length ? live : tasks;

  return pool.sort((a, b) => String(b.state.updatedAt ?? '').localeCompare(String(a.state.updatedAt ?? '')))[0] ?? null;
}

// The BLUE task for the branch checked out in the checkout that holds `dir`: its root, git folder, branch,
// folder and parsed state, or null when that checkout has no .blue/ or no task on its branch.
// blue-context.mjs reuses it. Throws on an unreadable checkout; callers fail open.
export function blueTaskAt(dir) {
  const root = checkoutRoot(dir);
  if (!root) return null;
  const blueDir = join(root, '.blue');
  if (!existsSync(blueDir)) return null;
  const gitDir = gitDirOf(root);
  const branch = gitDir && currentBranch(gitDir);
  if (!branch) return null;
  const task = taskForBranch(blueDir, branch);

  return task && { root, gitDir, blueDir, branch, ...task };
}

// blue-check.mjs computes the plan hash. It's loaded only when a hash is compared, to keep its imports off
// the common path; when it can't load, the hash check is skipped (null). A plan file that can't be read,
// such as a deleted spec.md, counts as a changed plan.
async function planHashOf(dir) {
  let hash;

  try {
    ({ planHashOf: hash } = await import('../skills/blue-factory/scripts/blue-check.mjs'));
  } catch {
    return null;
  }

  try {
    return hash(dir);
  } catch {
    return 'unreadable (spec.md, plan.md or tasks.json is missing)';
  }
}

export async function decideEdit(filePath) {
  try {
    const task = blueTaskAt(dirname(filePath));
    if (!task) return null;
    const inside = relative(task.blueDir, filePath);
    if (!inside.startsWith('..') && !isAbsolute(inside)) return null;
    const result = await gate(task);

    return result && IN_PROGRESS.some((name) => existsSync(join(task.gitDir, name))) ? null : result;
  } catch {
    return null;
  }
}

async function gate({ folder, dir, branch, state }) {
  if (UNGATED_PHASES.has(state.phase) || state.adopted) return null;
  const key = state.key ?? folder;
  const approval = state.approvals?.plan;

  if (!APPROVED.has(approval?.status)) {
    return {
      decision: 'deny',
      reason:
        `BLUE task ${key} on ${branch} is in phase ${state.phase ?? '?'} and its plan isn't approved yet ` +
        '(blue-factory Approvals: code starts only after the user approves the plan). ' +
        `Finish /blue:plan and end the turn at the approval gate. Files under .blue/${folder}/ stay editable. ` +
        `If the user dropped this task, ask them before changing .blue/${folder}/state.json.`,
    };
  }

  // An autonomous run fixes the plan itself and re-records the auto approval with the new hash when it
  // checks the code gate (blue-factory Autonomous re-approval), so the hash check would stop it for nothing.
  if (state.run?.autonomous || !approval.hash) return null;
  const now = await planHashOf(dir);
  if (!now || now === approval.hash) return null;

  return {
    decision: 'deny',
    reason:
      `BLUE task ${key}: spec.md, plan.md or tasks.json changed after the plan was approved ` +
      `(approved hash ${approval.hash}, now ${now}). Show the user what changed and get the plan approved again ` +
      '(blue-factory Approvals) before editing code. Progress belongs in state.json, never in tasks.json.',
  };
}

export function filePathOf(event) {
  const input = event?.toolCall?.args ?? event?.tool_input;
  const raw = input?.file_path ?? input?.notebook_path ?? input?.Path ?? input?.path ?? input?.TargetFile;

  return typeof raw === 'string' && raw ? raw : null;
}

function editPaths(event) {
  // Codex matches the Edit/Write hook but sends the whole patch in tool_input.command.
  // Inspect header lines only. A single patch can span both planning files and source.
  const patch = event?.tool_input?.command;
  if (event?.tool_name === 'apply_patch' && typeof patch === 'string') {
    const headers = /^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+)$/gm;
    return [...patch.matchAll(headers)].map((match) => match[1]);
  }
  const path = filePathOf(event);
  return path ? [path] : [];
}

if (isMain(import.meta.url)) {
  await runHook(async (event) => {
    const cwd = eventCwd(event);
    for (const raw of editPaths(event)) {
      const decision = await decideEdit(resolve(cwd, raw));
      if (decision) return decisionJson(decision, event);
    }
    return decisionJson(null, event);
  });
}
