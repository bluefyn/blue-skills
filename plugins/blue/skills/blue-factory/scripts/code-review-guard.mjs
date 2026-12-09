#!/usr/bin/env node
// PreToolUse hook on the Skill tool (the blue plugin's hooks/hooks.json). It blocks a /code-review call Claude makes when the level
// isn't the first argument, when the level is above config.review.maxLevel, or when the branch already had
// config.review.maxRounds reviews in this session. Exit 2 blocks the call and shows Claude the reason. A person who
// types /code-review themselves never passes through here.
//
// Rounds are counted per session and branch in $TMPDIR/claude-code-review-rounds/.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { CEILING, LEVELS, rank, reviewLevel } from './review-levels.mjs';

export const BLOCK = 2;

export function decide(args, caps, roundsUsed) {
  const level = reviewLevel(args);

  // ultra is a level too (a billed review in the cloud), only never one Claude may start.
  if (level !== 'ultra' && !LEVELS.includes(level)) {
    return {
      allow: false,
      reason:
        `/code-review needs its level as the first argument, as in \`/code-review ${caps.maxLevel} 1660\`. ` +
        "A level anywhere else becomes part of the target, and the review runs at the session's effort, which can be max.",
    };
  }

  if (level === 'ultra' || rank(level) > rank(caps.maxLevel)) {
    return {
      allow: false,
      reason:
        `/code-review ${level} is above the review cap (config.review.maxLevel is ${caps.maxLevel}). ` +
        `Run \`/code-review ${caps.maxLevel}\`. If the user asked for a deeper review, tell them they can type ` +
        `/code-review ${level} themselves: this hook only limits the reviews Claude starts.`,
    };
  }

  if (roundsUsed >= caps.maxRounds) {
    return {
      allow: false,
      reason:
        `This branch has had ${caps.maxRounds} /code-review rounds in this session (config.review.maxRounds). ` +
        "Don't review again. Report what's still open and stop, or in a /blue run add an escalations[] entry and " +
        'set status "blocked". The user can type /code-review themselves for another round.',
    };
  }

  return { allow: true };
}

// The config may lower the caps, never raise them: a value above CEILING, or one that isn't a level or a whole number
// of rounds, falls back to CEILING. Otherwise one edit to config.json would lift the cap the hook exists to hold.
export function capsWithin(review) {
  const { maxLevel, maxRounds } = review ?? {};

  return {
    maxLevel: LEVELS.includes(maxLevel) && rank(maxLevel) <= rank(CEILING.maxLevel) ? maxLevel : CEILING.maxLevel,
    maxRounds:
      Number.isInteger(maxRounds) && maxRounds >= 1 && maxRounds <= CEILING.maxRounds ? maxRounds : CEILING.maxRounds,
  };
}

const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
};

// The plugin's config.json, then the engineer's .blue/config.json in the project. capsWithin clamps the result, so an
// override can lower the caps and never raise them. With neither readable, the ceiling holds.
function caps(projectDir) {
  const shipped = readJson(new URL('../config.json', import.meta.url));
  const mine = readJson(join(projectDir, '.blue/config.json'));
  if (!shipped && !mine) return CEILING;

  return capsWithin({ ...shipped?.review, ...mine?.review });
}

function branchOf(cwd) {
  try {
    return execFileSync('git', ['-C', cwd, 'branch', '--show-current'], { encoding: 'utf8', stdio: 'pipe' }).trim();
  } catch {
    return '';
  }
}

function main(input) {
  let event;

  try {
    event = JSON.parse(input);
  } catch {
    return 0;
  }

  if (event?.tool_name !== 'Skill' || event.tool_input?.skill !== 'code-review') return 0;

  const cwd = event.cwd ?? process.cwd();
  const key = createHash('sha256').update(`${event.session_id}\n${branchOf(cwd)}`).digest('hex').slice(0, 24);
  const dir = join(tmpdir(), 'claude-code-review-rounds');
  const counter = join(dir, key);

  let used = 0;

  try {
    used = Number(readFileSync(counter, 'utf8')) || 0;
  } catch {
    // The first review of this branch in this session.
  }

  const verdict = decide(event.tool_input.args, caps(process.env.CLAUDE_PROJECT_DIR ?? cwd), used);

  if (!verdict.allow) {
    process.stderr.write(`Blocked by the review cap: ${verdict.reason}\n`);

    return BLOCK;
  }

  mkdirSync(dir, { recursive: true, mode: 0o700 });
  writeFileSync(counter, String(used + 1));

  return 0;
}

// Claude Code runs the tool anyway when a hook fails with any code but 2, so an error here blocks the review
// instead of letting it through uncounted.
function guard(input) {
  try {
    return main(input);
  } catch (error) {
    process.stderr.write(
      `Blocked: the review cap couldn't be checked (${error.message}). Tell the user; they can type /code-review themselves.\n`,
    );

    return BLOCK;
  }
}

// Node runs a script by its real path, so a hook command that reaches it through a symlink must compare real paths,
// or the hook would never run and every review would pass.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  process.exitCode = guard(readFileSync(0, 'utf8'));
}
