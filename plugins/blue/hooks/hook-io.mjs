// What the Claude Code hooks in this folder share: reading the hook JSON, writing a PreToolUse decision,
// failing open, and knowing when a file runs as the hook rather than as an import from a test.

import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Whether `url` (a module's import.meta.url) is the script node started. Node resolves symlinks in
// import.meta.url but not in argv[1], so a project folder reached through a symlink would otherwise
// make every hook skip its own run.
export function isMain(url) {
  try {
    return url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
}

// Reads the hook JSON from stdin, passes it to `handle`, and writes whatever text `handle` returns.
// Any error writes nothing and leaves the exit code at 0, so a bug in a hook never blocks the session.
export async function runHook(handle) {
  try {
    let input = '';
    for await (const chunk of process.stdin) input += chunk;
    const out = await handle(JSON.parse(input));
    if (out) process.stdout.write(out);
  } catch {
    // fail open
  }
}

// A PreToolUse permission decision ({decision: 'deny' | 'ask', reason}) as Claude Code reads it, or
// nothing to let the tool call run.
export function decisionJson(result) {
  if (!result) return '';

  return JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: result.decision,
      permissionDecisionReason: result.reason,
    },
  });
}
