#!/usr/bin/env node
// PreToolUse hook (mcp__.*__save_issue): a new Linear issue needs an owner.
//
// Linear's save_issue creates an issue when the call has no `id`. A create that leaves `assignee` out is
// denied, and the reason says what to pass: "me" (the engineer whose session this is) or the person the
// user named. A create that passes `assignee: null` on purpose asks the user first, because an issue with
// no owner is theirs to decide. Updates pass: the hook can't see who an existing issue belongs to, so
// picking one up follows the blue plugin: skills/blue-factory/references/linear.md.
//
// Reads Claude Code's hook JSON on stdin and prints a permission decision as JSON, or nothing to allow. It
// fails open: any error exits 0 with no output, so a bug here never blocks work.

import { decisionJson, isMain, runHook } from './hook-io.mjs';

const SAVE_ISSUE = /^mcp__.+__save_issue$/;

const MISSING_REASON =
  'A new Linear issue needs an owner. Pass assignee: "me" so it goes to the engineer running this session, ' +
  'or the name of the person the user said should own it (blue plugin: skills/blue-factory/references/linear.md).';

const UNOWNED_REASON = 'This creates a Linear issue with no owner (assignee: null). Allow it only if you want the issue left unassigned.';

const isBlank = (value) => value === null || (typeof value === 'string' && value.trim() === '');

export function decideIssue({ tool_name: tool, tool_input: input } = {}) {
  if (!SAVE_ISSUE.test(tool)) return null;
  if (!input || typeof input !== 'object') return null;

  // With an id the call updates an existing issue.
  if (typeof input.id === 'string' && input.id.trim() !== '') return null;

  if (input.assignee === undefined) return { decision: 'deny', reason: MISSING_REASON };
  if (isBlank(input.assignee)) return { decision: 'ask', reason: UNOWNED_REASON };

  return null;
}

if (isMain(import.meta.url)) await runHook((input) => decisionJson(decideIssue(input)));
