// What the Claude Code, Codex and Antigravity hooks in this folder share: reading the hook JSON,
// detecting which host invoked the hook, writing a PreToolUse decision or SessionStart injection,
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

// Antigravity sends camelCase protojson payloads (`hookEventName`, `toolCall`, `workspacePaths`,
// `conversationId`); Claude Code and Codex send snake_case (`hook_event_name`, `tool_name`, `tool_input`).
export function isAntigravityEvent(event) {
  return Boolean(
    event &&
      typeof event === 'object' &&
      ('toolCall' in event || 'hookEventName' in event || 'workspacePaths' in event || 'conversationId' in event),
  );
}

// The workspace directory from the host's hook payload, falling back to process.cwd().
export function eventCwd(event) {
  if (typeof event?.cwd === 'string' && event.cwd) return event.cwd;
  if (Array.isArray(event?.workspacePaths) && typeof event.workspacePaths[0] === 'string' && event.workspacePaths[0]) {
    return event.workspacePaths[0];
  }

  return process.cwd();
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

// A PreToolUse permission decision ({decision: 'deny' | 'ask', reason}) formatted for whichever host
// sent `event`. For Claude Code, nothing lets the tool call run; for Antigravity, `"allow"` delegates
// to the next hook or default policy, and `"ask"` maps to `"force_ask"` so cached Always-Allow grants
// cannot bypass safety prompts.
export function decisionJson(result, event) {
  if (isAntigravityEvent(event)) {
    if (!result) return JSON.stringify({ decision: 'allow' });

    return JSON.stringify({
      decision: result.decision === 'ask' ? 'force_ask' : result.decision,
      reason: result.reason,
    });
  }

  if (!result) return '';

  return JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: result.decision,
      permissionDecisionReason: result.reason,
    },
  });
}

// SessionStart context injection formatted for whichever host sent `event`. Claude Code reads plain
// stdout lines; Antigravity parses strict protojson `{ injectSteps: [{ systemMessage: { systemMessage } }] }`.
export function sessionStartOutput(text, event) {
  if (isAntigravityEvent(event)) {
    if (!text) return '{}';

    return JSON.stringify({
      injectSteps: [{ systemMessage: { systemMessage: text } }],
    });
  }

  return text ? `${text}\n` : '';
}
