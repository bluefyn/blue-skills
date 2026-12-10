#!/usr/bin/env node
// SessionStart hook (Claude Code: compact|resume; Antigravity: SessionStart): when the session's branch
// has a BLUE task, emit one line naming it, its phase and checkpoint, the next step /blue:status would
// give, and where its state and phase skill live. Compaction drops the BLUE skills and state from context;
// this line points the session back.
//
// Reads Claude Code or Antigravity hook JSON on stdin. Prints plain stdout for Claude Code, or strict
// protojson `{ injectSteps }` for Antigravity. Prints nothing / `{}` when there is no task, and fails open.

import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { blueTaskAt } from './plan-gate.mjs';
import { eventCwd, isMain, runHook, sessionStartOutput } from './hook-io.mjs';

// The blue plugin's folder. Claude Code sets CLAUDE_PLUGIN_ROOT and Antigravity sets PLUGIN_ROOT;
// this file's own location is the fallback.
const PLUGIN_ROOT =
  process.env.CLAUDE_PLUGIN_ROOT || process.env.PLUGIN_ROOT || fileURLToPath(new URL('..', import.meta.url));

// blue-status.mjs's next step for the task, the same text /blue:status prints; null when it can't load.
async function nextStepOf(state, key) {
  try {
    const { nextStep } = await import('../skills/blue-factory/scripts/blue-status.mjs');

    return nextStep(state, undefined, key);
  } catch {
    return null;
  }
}

export async function contextLine(cwd) {
  const task = blueTaskAt(cwd);
  if (!task || task.state.phase === 'done') return '';
  const { state } = task;
  const key = state.key ?? task.folder;
  const phase = state.phase ?? 'start';
  const { step, note } = state.checkpoint ?? {};
  const where = step ? `checkpoint ${step}${note ? ` (${note})` : ''}` : 'no checkpoint';
  const next = await nextStepOf(state, task.folder);
  const skill = join(PLUGIN_ROOT, 'skills', `blue-${phase}`, 'SKILL.md');
  const text =
    `BLUE task ${key} is on this branch (${task.branch}): phase ${phase}, status ${state.status ?? '?'}, ${where}. ` +
    (next ? `Next: ${next}. ` : '') +
    `Before going on, read ${join(task.dir, 'state.json')} and ${skill}.`;

  return text.replace(/\s+/g, ' ');
}

if (isMain(import.meta.url)) {
  await runHook(async (event) => {
    const line = await contextLine(eventCwd(event));

    return sessionStartOutput(line, event);
  });
}
