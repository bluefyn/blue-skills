#!/usr/bin/env node
// The verification layer's contract, checked from text and config alone (no model calls). It fails when a
// /code-review could run above its level cap, a review or CI loop has no cap, or a wait has no time limit.
//
// Usage:
//   node blue-contract.mjs [--repo <repo>]   print the bounds and each violation; exit 1 on a violation
//
// The plugin's own files are always checked. The repo's docs (REPO_RULES, and the repo files in REVIEW_FILES) are
// checked only with --repo, and a repo that lacks one of them skips it: they belong to the repo, not to BLUE.

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { isMain } from './is-main.mjs';
import { TIERS } from './triage.mjs';
import { CEILING, LEVELS, rank, reviewLevel } from './review-levels.mjs';

export { CEILING, LEVELS, rank, reviewLevel };

const CONFIG = 'skills/blue-factory/config.json';

// Lines each file must keep (or must not contain) for the caps to hold. A failing rule names the file and why.
const RULES = [
  {
    file: 'skills/verify-all/SKILL.md',
    includes: [
      'The level is always the first argument',
      'review.maxLevel',
      'review.repeatLevel',
      'review.maxRounds',
      'waits.reviewMinutes',
      'retries.verify',
      'TaskStop',
      'run it again once',
      'time-limit.mjs',
      'waits.checkMinutes',
      'The security review runs alongside',
      'code-review-guard.mjs',
      "doesn't stop the run",
      'watchdog',
    ],
    excludes: [/at the same level/, /In an autonomous `\/blue` run/],
    why: 'verify-all must put the level first, cap it, count rounds, time-limit its waits, watch its agents and never stall a /blue run',
  },
  {
    file: 'skills/blue-ship/SKILL.md',
    includes: [
      'config.review.maxRounds',
      'loops.review',
      'Runs without you',
      '`shipped`',
      '`blocked`',
      '`waiting`',
      'Never ask mid-run',
      'request_keep_awake',
      'config.retries.ship',
      'watchdog',
    ],
    why: 'blue-ship must ask only in its preflight, count every loop and end each run shipped, blocked or waiting',
  },
  {
    file: 'skills/blue-factory/SKILL.md',
    includes: [
      'config.review.maxRounds',
      'config.waits.reviewMinutes',
      'config.waits.checkMinutes',
      'time-limit.mjs',
      'never raise them',
      'watchdog',
    ],
    why: 'the loop protocol must cover reviews, background waits must have a time limit, and overrides must not raise caps',
  },
  {
    file: 'skills/blue-babysit-pr/SKILL.md',
    includes: [
      'config.waits.ciWatchMinutes',
      'config.waits.prWatchMinutes',
      'time-limit.mjs',
      'pr-feedback.mjs" watch',
      'config.retries.babysit',
      '.blue/babysit-pr-',
    ],
    excludes: [/\/loop\b/],
    why: 'babysit must start its watcher under a time limit, keep its state across sessions and never suggest an open /loop',
  },
  {
    file: 'hooks/hooks.json',
    includes: ['"matcher": "Skill"', 'code-review-guard.mjs'],
    why: 'the hook that enforces the review level and round cap at runtime must stay registered',
  },
];

// The same kind of rules for files in the repo BLUE works on, checked only when one is given.
const REPO_RULES = [
  {
    file: 'docs/PR_REVIEW_PROCESS.md',
    excludes: [/low \| medium \| high/],
    why: 'the process doc must not offer a review level above medium',
  },
];

// Files whose /code-review calls must name a level first and stay under the cap.
const REVIEW_FILES = [
  'skills/verify-all/SKILL.md',
  'skills/blue-ship/SKILL.md',
  'skills/blue-factory/SKILL.md',
  'skills/blue-babysit-pr/SKILL.md',
  'skills/blue-yolo/SKILL.md',
  'commands/yolo.md',
];

const REPO_REVIEW_FILES = ['docs/PR_REVIEW_PROCESS.md', 'REVIEW.md', '.github/pull_request_template.md'];

// Summary lines and examples teach a level too, written without the slash.
const LEVEL_MENTION = new RegExp(`(?<![/\\w-])code-review (${[...LEVELS, 'ultra'].join('|')})\\b`, 'g');

class BlueContractError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = 'BlueContractError';
  }
}

// The levels a review asked for at `requested` may print in its header. On Opus 5.5 and Sonnet 5.5, medium loads the
// recipe whose header says "high" (verify-all step 5).
export function allowedHeaders(requested) {
  return requested === 'medium' ? ['medium', 'high'] : [requested];
}

// Whether a review at or under `maxLevel` may print this header.
export const headerWithin = (header, maxLevel) =>
  LEVELS.slice(0, rank(maxLevel) + 1).some((level) => allowedHeaders(level).includes(header));

const isCount = (value, max = Infinity) => Number.isInteger(value) && value >= 1 && value <= max;

function levelError(name, level, cap, capName) {
  if (!LEVELS.includes(level)) return `${name} "${level}" is not a level`;
  if (rank(level) > rank(cap)) return `${name} "${level}" is above ${capName} "${cap}"`;

  return null;
}

export function checkConfig(config) {
  const review = config?.review;
  const waits = config?.waits;

  if (!review) return ['config.json has no "review" block'];

  const errors = [
    levelError('review.maxLevel', review.maxLevel, CEILING.maxLevel, 'the ceiling'),
    ...TIERS.map((tier) =>
      levelError(`review.levelByTier.${tier}`, review.levelByTier?.[tier], review.maxLevel, 'review.maxLevel'),
    ),
    levelError('review.repeatLevel', review.repeatLevel, review.maxLevel, 'review.maxLevel'),
  ].filter(Boolean);

  if (!isCount(review.maxRounds, CEILING.maxRounds))
    errors.push(`review.maxRounds must be a whole number from 1 to ${CEILING.maxRounds}, got ${review.maxRounds}`);

  for (const key of ['reviewMinutes', 'checkMinutes', 'ciWatchMinutes', 'prWatchMinutes']) {
    if (!isCount(waits?.[key])) errors.push(`waits.${key} must be a whole number of minutes, got ${waits?.[key]}`);
  }

  for (const key of ['verify', 'ship', 'babysit']) {
    if (!isCount(config.retries?.[key])) errors.push(`retries.${key} must be a whole number above 0`);
  }

  return errors;
}

// Each `/code-review …` call written in backticks. A bare `/code-review` names the skill and isn't a call, and a
// call right after "never" is a counter-example.
export function reviewCalls(text) {
  const calls = [];
  const lines = text.split('\n');

  lines.forEach((line, index) => {
    for (const match of line.matchAll(/`\/code-review(?:\s+([^`]*))?`/g)) {
      const args = (match[1] ?? '').trim();
      if (!args) continue;
      if (/\bnever\s*$/i.test(line.slice(0, match.index))) continue;
      // A counts line ("`/code-review medium: 3 found …`") names its level with a colon after it.
      calls.push({ line: index + 1, args, level: reviewLevel(args)?.replace(/[:,.]$/, '') });
    }
  });

  return calls;
}

export function checkReviewCalls(file, text, maxLevel) {
  const errors = [];

  for (const call of reviewCalls(text)) {
    if (!LEVELS.includes(call.level)) {
      errors.push(`${file}:${call.line}: \`/code-review ${call.args}\` doesn't start with a level`);
    } else if (rank(call.level) > rank(maxLevel)) {
      errors.push(`${file}:${call.line}: \`/code-review ${call.args}\` is above review.maxLevel "${maxLevel}"`);
    }
  }

  text.split('\n').forEach((line, index) => {
    for (const match of line.matchAll(LEVEL_MENTION)) {
      if (match[1] === 'ultra' || rank(match[1]) > rank(maxLevel)) {
        errors.push(`${file}:${index + 1}: "code-review ${match[1]}" is above review.maxLevel "${maxLevel}"`);
      }
    }
  });

  return errors;
}

// verify-all step 5's tier table must say what config.review.levelByTier says.
export function checkTierTable(text, levelByTier) {
  const errors = [];

  for (const tier of TIERS) {
    const row = text.match(new RegExp(`^\\| \`${tier}\` \\| \`/code-review (\\w+)\` \\|$`, 'm'));
    if (!row) errors.push(`verify-all step 5 has no \`${tier}\` row`);
    else if (row[1] !== levelByTier?.[tier])
      errors.push(`verify-all step 5 runs \`${tier}\` at ${row[1]}, config says ${levelByTier?.[tier]}`);
  }

  return errors;
}

export function checkRules(readFile, rules = RULES) {
  const errors = [];

  for (const rule of rules) {
    const text = readFile(rule.file);

    for (const needle of rule.includes ?? []) {
      if (!text.includes(needle)) errors.push(`${rule.file}: missing "${needle}" (${rule.why})`);
    }

    for (const pattern of rule.excludes ?? []) {
      const line = text.split('\n').findIndex((candidate) => pattern.test(candidate));
      if (line >= 0) errors.push(`${rule.file}:${line + 1}: matches ${pattern} (${rule.why})`);
    }
  }

  return errors;
}

// A model of the review loop that verify-all step 5 and blue-ship step 3 describe. `review(level, round)` stands in
// for /code-review and returns how many blocking findings are still open after the fixes. Outside BLUE, a second
// pass that still finds bugs stops the run; a /blue run goes on to blue-ship's reruns. Every path ends at the cap.
export function simulateReviews(config, { tier, inBlue, review }) {
  const { levelByTier, repeatLevel, maxRounds } = config.review;
  const runs = [];
  let open = 0;

  const run = (level) => {
    if (runs.length >= maxRounds) return false;
    runs.push(level);
    open = review(level, runs.length);

    return true;
  };

  run(levelByTier[tier]);
  if (open > 0) run(repeatLevel);
  if (open > 0 && !inBlue) return { runs, outcome: 'stopped' };

  for (let attempt = 1; open > 0 && attempt <= config.retries.ship; attempt += 1) {
    if (!run(repeatLevel)) break;
  }

  return { runs, outcome: open > 0 ? 'escalated' : 'clean' };
}

const ENDS = ['shipped', 'blocked', 'waiting'];

// A path longer than this is a loop: the model stops it instead of hanging the test.
const MAX_STEPS = 200;

// The security agent and the push get one retry each.
const ONE_RETRY = 2;

// A model of one /blue:ship run (blue-ship, "Runs without you"), driven by config. Each stub returns what that step
// sees on its nth attempt. A run must end shipped, blocked or waiting, and ask questions only at a waiting end.
export function simulateShip(config, stubs) {
  const trace = [];
  const end = (state, why) => ({ state, why, trace });

  const step = (name) => {
    trace.push(name);

    return trace.length <= MAX_STEPS;
  };

  // Runs a step until it returns `done`, up to `cap` attempts. Returns the run's end when it gives up, else null.
  const retry = (name, stub, done, cap, why) => {
    for (let attempt = 1; ; attempt += 1) {
      const result = stub(attempt);
      if (!step(`${name} ${result}`)) return end('loop', name);
      if (result === done) return null;
      if (attempt >= cap) return end('blocked', why);
    }
  };

  if (stubs.questions > 0) return end('waiting', 'preflight question');

  // blue-ship step 5: the task already has a PR. A merged or closed one ends the run here. An open one is checked and
  // reviewed again below, and asks the user instead of blocking once its review rounds are used up.
  if (stubs.pr === 'merged') return end('shipped', 'PR already merged');
  if (stubs.pr === 'closed') return end('waiting', 'PR closed without merging');

  // verify-all step 2 fixes and reruns a failing or timed-out check. The security agent starts alongside the review,
  // and a timeout gets one foreground rerun.
  const unchecked =
    retry('check', stubs.check, 'pass', config.retries.verify, 'a check keeps failing') ??
    retry('security agent', stubs.securityAgent, 'report', ONE_RETRY, 'the security review timed out twice');
  if (unchecked) return unchecked;

  if (!headerWithin(stubs.header, config.review.maxLevel)) {
    step(`header ${stubs.header}`);

    return end('blocked', 'a review ran above its cap');
  }

  const reviews = simulateReviews(config, { tier: stubs.tier, inBlue: true, review: stubs.review });
  for (const level of reviews.runs) step(`review ${level}`);

  if (reviews.outcome === 'escalated') {
    return stubs.pr === 'open' ? end('waiting', 're-ship out of review rounds') : end('blocked', 'review rounds used up');
  }

  // Security findings: fixed, then checked against the brief, up to retries.ship attempts.
  let open = stubs.security(0);

  for (let attempt = 1; open > 0; attempt += 1) {
    if (attempt > config.retries.ship) return end('blocked', 'a security finding stays open');
    open = stubs.security(attempt);
    if (!step(`security fix ${open}`)) return end('loop', 'security fixes');
  }

  if (stubs.hold) return end('waiting', 'push gate');

  return (
    retry('commit', stubs.commit, 'pass', config.retries.ship, 'the pre-commit hook keeps failing') ??
    retry('push', stubs.push, 'pass', ONE_RETRY, 'push or PR creation failed twice') ??
    end('shipped', 'PR open')
  );
}

const outcomes = {
  ok: () => 'pass',
  once: (attempt) => (attempt === 1 ? 'fail' : 'pass'),
  timeout: (attempt) => (attempt === 1 ? 'timeout' : 'pass'),
  never: () => 'fail',
};

const agents = { report: () => 'report', once: (run) => (run === 1 ? 'timeout' : 'report'), never: () => 'timeout' };

const findings = { none: () => 0, once: (round) => (round === 1 ? 2 : 0), never: () => 1 };

// What a ship run can meet at each step, by the name of the stub above that plays it.
const SITUATIONS = {
  questions: [0, 1],
  pr: ['none', 'open', 'merged', 'closed'],
  check: Object.keys(outcomes),
  securityAgent: Object.keys(agents),
  header: ['medium', 'high', 'max'],
  tier: TIERS,
  review: Object.keys(findings),
  security: Object.keys(findings),
  hold: [false, true],
  commit: ['ok', 'once', 'never'],
  push: ['ok', 'once', 'never'],
};

// Every combination of situations. Many take the same path (a preflight question ends the run before anything
// else), so the distinct paths are counted. Each must reach an end within a fixed number of steps.
export function exploreShip(config) {
  const counts = { shipped: 0, blocked: 0, waiting: 0 };
  const problems = [];
  const seen = new Set();
  let longest = 0;

  const combinations = Object.entries(SITUATIONS).reduce(
    (list, [name, values]) => list.flatMap((pick) => values.map((value) => ({ ...pick, [name]: value }))),
    [{}],
  );

  for (const pick of combinations) {
    const run = simulateShip(config, {
      ...pick,
      check: outcomes[pick.check],
      securityAgent: agents[pick.securityAgent],
      review: findings[pick.review],
      security: (round) => findings[pick.security](round + 1),
      commit: outcomes[pick.commit],
      push: outcomes[pick.push],
    });

    const path = `${run.state} (${run.why}): ${run.trace.join(' > ')}`;
    if (seen.has(path)) continue;
    seen.add(path);

    longest = Math.max(longest, run.trace.length);
    if (ENDS.includes(run.state)) counts[run.state] += 1;
    else problems.push(`${Object.values(pick).join('/')}: ${run.state} (${run.why})`);
  }

  return { paths: seen.size, combinations: combinations.length, counts, longest, problems };
}

function bounds(config) {
  return {
    reviewRounds: config.review.maxRounds,
    reviewMinutes: config.review.maxRounds * config.waits.reviewMinutes,
    checkReruns: config.retries.verify,
    babysitRounds: config.retries.babysit,
    ciWatchMinutes: config.waits.ciWatchMinutes,
    prWatchMinutes: config.waits.prWatchMinutes,
  };
}

// The plugin's root: the folder holding skills/ and hooks/, three levels above this script.
export const PLUGIN_ROOT = fileURLToPath(new URL('../../..', import.meta.url));

// `root` is the plugin's folder; `repo`, when given, is the repo whose docs are checked too.
export function checkRepo(root = PLUGIN_ROOT, repo = null) {
  const reader = (base) => (file) => {
    try {
      return readFileSync(join(base, file), 'utf8');
    } catch (error) {
      throw new BlueContractError(`cannot read ${file}`, { cause: error });
    }
  };
  const readFile = reader(root);
  // A repo file the repo doesn't have is skipped: not every repo keeps these docs.
  const repoFiles = (files) => (repo ? files.filter((file) => existsSync(join(repo, file))) : []);

  let config;

  try {
    config = JSON.parse(readFile(CONFIG));
  } catch (error) {
    if (error instanceof BlueContractError) throw error;
    throw new BlueContractError(`${CONFIG} is not valid JSON: ${error.message}`, { cause: error });
  }

  const errors = checkConfig(config);
  if (errors.length > 0) return { errors, bounds: null };

  for (const file of REVIEW_FILES) errors.push(...checkReviewCalls(file, readFile(file), config.review.maxLevel));
  for (const file of repoFiles(REPO_REVIEW_FILES)) errors.push(...checkReviewCalls(file, reader(repo)(file), config.review.maxLevel));
  errors.push(...checkTierTable(readFile('skills/verify-all/SKILL.md'), config.review.levelByTier));
  errors.push(...checkRules(readFile));
  const repoRules = REPO_RULES.filter((rule) => repoFiles([rule.file]).length > 0);
  if (repoRules.length > 0) errors.push(...checkRules(reader(repo), repoRules));

  const ship = exploreShip(config);

  errors.push(...ship.problems.slice(0, 10));
  if (ship.problems.length > 10) errors.push(`… and ${ship.problems.length - 10} more ship paths`);

  return { errors, bounds: bounds(config), ship };
}

function main(args) {
  const out = (line) => process.stdout.write(`${line}\n`);
  const at = args.indexOf('--repo');
  const repo = at >= 0 ? resolve(args[at + 1]) : null;

  const { errors, bounds: limits, ship } = checkRepo(PLUGIN_ROOT, repo);
  for (const line of errors) out(`error: ${line}`);
  if (errors.length > 0) return 1;

  out(
    `ok: ${ship.paths} /blue:ship paths from ${ship.combinations} combinations, every one ends ` +
      `(${ship.counts.shipped} shipped, ${ship.counts.blocked} blocked, ${ship.counts.waiting} waiting) ` +
      `within ${ship.longest} steps`,
  );

  out(
    `ok: at most ${limits.reviewRounds} /code-review rounds (${limits.reviewMinutes} min), ` +
      `${limits.checkReruns} check reruns, ${limits.babysitRounds} babysit rounds that write to GitHub; ` +
      `a babysit watch ends after ${limits.ciWatchMinutes} min while checks run and ${limits.prWatchMinutes} min on a quiet PR`,
  );

  return 0;
}

if (isMain(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    if (!(error instanceof BlueContractError)) throw error;
    process.stderr.write(`blue-contract: ${error.message}\n`);
    process.exitCode = 2;
  }
}
