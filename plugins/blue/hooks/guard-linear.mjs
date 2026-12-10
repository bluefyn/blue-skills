#!/usr/bin/env node
// PreToolUse hook (Claude Code: mcp__.*__save_issue; Antigravity: call_mcp_tool|.*save_issue):
// a new Linear issue needs an owner, and when the repo's `.blue.json` names a Linear project
// (`taskSource.project`), it goes in that project too.
//
// Linear's save_issue creates an issue when the call has no `id`. A create that leaves `assignee` out is
// denied, and the reason says what to pass: "me" (the engineer whose session this is) or the person the
// user named. A create that passes `assignee: null` on purpose asks the user first, because an issue with
// no owner is theirs to decide. When the repo configures `taskSource.project`, a create that leaves
// `project` out is denied with that name in the reason, and one naming another project asks first.
// Updates pass: the hook can't see who an existing issue belongs to, so picking one up follows
// the blue plugin: skills/blue-factory/references/linear.md.
//
// Reads Claude Code or Antigravity hook JSON on stdin and prints a permission decision as JSON.
// It fails open: any error exits 0 with no output, so a bug here never blocks work.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { decisionJson, isMain, runHook } from './hook-io.mjs';
import { checkoutRoot } from './plan-gate.mjs';

const CLAUDE_SAVE_ISSUE = /^mcp__.+__save_issue$/;
const DIRECT_SAVE_ISSUE = /(?:^mcp__?.+__?|^linear.*_)save_issue$/i;

const MISSING_REASON =
  'A new Linear issue needs an owner. Pass assignee: "me" so it goes to the engineer running this session, ' +
  'or the name of the person the user said should own it (blue plugin: skills/blue-factory/references/linear.md).';

const UNOWNED_REASON = 'This creates a Linear issue with no owner (assignee: null). Allow it only if you want the issue left unassigned.';

const missingProjectReason = (project) =>
  `A new Linear issue for this repo goes in the project "${project.name}" (team ${project.team || 'BLU'}). Pass project: "${project.name}", ` +
  'or the project the user named for it (blue plugin: skills/blue-factory/references/linear.md).';

const otherProjectReason = (project, given) =>
  `This creates a Linear issue in the project "${given}", not "${project.name}", where this repo's work is tracked. ` +
  'Allow it only if the issue belongs to that project.';

const isBlank = (value) => value === null || value === undefined || (typeof value === 'string' && value.trim() === '');

const normalise = (value) => value.trim().toLowerCase().replace(/\s+/g, ' ');

// Optional per-repo Linear project requirement from `<repo-root>/.blue.json` (`taskSource.project`).
// Returns null when the repo has no `.blue.json` or doesn't configure a project.
export function configuredProject(cwd) {
  if (typeof cwd !== 'string' || !cwd) return null;

  try {
    const root = checkoutRoot(cwd);
    if (!root) return null;
    const config = JSON.parse(readFileSync(join(root, '.blue.json'), 'utf8'));
    const ts = config?.taskSource;
    if (typeof ts?.project !== 'string' || !ts.project.trim()) return null;

    return {
      name: ts.project.trim(),
      team: typeof ts.team === 'string' && ts.team.trim() ? ts.team.trim() : 'BLU',
      slug: typeof ts.projectSlug === 'string' ? ts.projectSlug.trim().toLowerCase() : '',
      slugId: typeof ts.projectSlugId === 'string' ? ts.projectSlugId.trim().toLowerCase() : '',
    };
  } catch {
    return null;
  }
}

// Whether `given` names `project`: its name, its URL slug, the slug's id, or a URL holding the slug.
export function isProject(given, project) {
  if (typeof given !== 'string' || !project) return false;
  const text = normalise(given);
  if (text === normalise(project.name)) return true;
  if (project.slug && (text === project.slug || text.includes(`/project/${project.slug}`))) return true;
  if (project.slugId && text === project.slugId) return true;

  return false;
}

function extractSaveIssue(event) {
  if (!event || typeof event !== 'object') return null;

  if (event.toolCall && typeof event.toolCall === 'object') {
    const { name, args } = event.toolCall;
    if (name === 'call_mcp_tool') {
      if (args?.ToolName !== 'save_issue') return null;
      const server = typeof args?.ServerName === 'string' ? args.ServerName : '';
      if (server && !/linear/i.test(server)) return null;

      return args?.Arguments && typeof args.Arguments === 'object' ? args.Arguments : null;
    }
    if (typeof name === 'string' && DIRECT_SAVE_ISSUE.test(name)) {
      return args && typeof args === 'object' ? args : null;
    }

    return null;
  }

  if (typeof event.tool_name === 'string' && CLAUDE_SAVE_ISSUE.test(event.tool_name)) {
    return event.tool_input && typeof event.tool_input === 'object' ? event.tool_input : null;
  }

  return null;
}

export function decideIssue(event = {}, project) {
  const input = extractSaveIssue(event);
  if (!input) return null;

  // With an id the call updates an existing issue.
  if (typeof input.id === 'string' && input.id.trim() !== '') return null;

  const requiredProject =
    project !== undefined
      ? project
      : configuredProject(
          (typeof event?.cwd === 'string' && event.cwd) ||
            (Array.isArray(event?.workspacePaths) ? event.workspacePaths[0] : undefined),
        );

  if (input.assignee === undefined) return { decision: 'deny', reason: MISSING_REASON };

  if (requiredProject) {
    if (isBlank(input.project)) return { decision: 'deny', reason: missingProjectReason(requiredProject) };
    if (!isProject(input.project, requiredProject)) {
      return { decision: 'ask', reason: otherProjectReason(requiredProject, String(input.project)) };
    }
  }

  if (isBlank(input.assignee)) return { decision: 'ask', reason: UNOWNED_REASON };

  return null;
}

if (isMain(import.meta.url)) await runHook((event) => decisionJson(decideIssue(event), event));
