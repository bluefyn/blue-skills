#!/usr/bin/env node
// What each /code-review run cost, read offline from Claude Code's transcripts (no model calls): the level asked
// for, the level its header printed, the agents it launched, its tokens and how long it took. It also counts the
// requests that rewrote a whole cache after an idle gap, which is what a run left going overnight pays for.
//
// Usage:
//   node blue-review-usage.mjs [--projects <dir>] [--since <YYYY-MM-DD>] [--json] [--check]
//
// --projects defaults to every ~/.claude/projects folder of this checkout and its worktrees. --check exits 1 when a
// review didn't start with a level or printed a level above config.review.maxLevel.

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';

import { isMain } from './is-main.mjs';
import { LEVELS, allowedHeaders, headerWithin, rank, reviewLevel } from './blue-contract.mjs';

// A cache entry lives 5 minutes for subagents: a gap longer than that, followed by more cache writes than reads,
// is a request that paid for its whole context again.
const IDLE_MS = 5 * 60 * 1000;

const HEADER = new RegExp(`^\`(${LEVELS.join('|')}) effort`);

class BlueUsageError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = 'BlueUsageError';
  }
}

export function parseLines(text) {
  const records = [];

  text.split('\n').forEach((line, index) => {
    if (!line.trim()) return;

    try {
      records.push({ ...JSON.parse(line), line: index + 1 });
    } catch {
      // A transcript cut off mid-write ends in a partial line; the rest still reads.
    }
  });

  return records;
}

const blocks = (record) => (Array.isArray(record.message?.content) ? record.message.content : []);

// One entry per API response: Claude Code writes a record per content block with the same message id, and the
// last one carries the final usage. `id` and `model` let blue-cost.mjs count each response once and price it.
export function responses(records) {
  const byId = new Map();

  for (const record of records) {
    const message = record.message;
    if (record.type !== 'assistant' || !message?.id || !message.usage) continue;
    const at = Date.parse(record.timestamp);
    const seen = byId.get(message.id);

    byId.set(message.id, { id: message.id, at: seen?.at ?? at, end: at, model: message.model, usage: message.usage });
  }

  return [...byId.values()].sort((a, b) => a.at - b.at);
}

function sumUsage(list) {
  const total = { calls: list.length, input: 0, cacheWrite: 0, cacheRead: 0, output: 0 };

  for (const { usage } of list) {
    total.input += usage.input_tokens ?? 0;
    total.cacheWrite += usage.cache_creation_input_tokens ?? 0;
    total.cacheRead += usage.cache_read_input_tokens ?? 0;
    total.output += usage.output_tokens ?? 0;
  }

  return total;
}

export function idleCacheMisses(list) {
  let misses = 0;

  for (let index = 1; index < list.length; index += 1) {
    const { usage } = list[index];
    const write = usage.cache_creation_input_tokens ?? 0;
    const read = usage.cache_read_input_tokens ?? 0;
    if (list[index].at - list[index - 1].end > IDLE_MS && write > read) misses += 1;
  }

  return misses;
}

// Every /code-review run in one session. `agents` maps an Agent tool-use id to that subagent's responses, and
// `main` is the session's own responses.
export function reviewsIn(records, agents = new Map(), main = responses(records)) {
  const events = [];

  for (const record of records) {
    const at = Date.parse(record.timestamp);

    for (const block of blocks(record)) {
      if (record.type === 'assistant' && block.type === 'tool_use') events.push({ at, record, block });
      if (record.type === 'user' && block.type === 'text' && HEADER.test(block.text ?? ''))
        events.push({ at, header: block.text.match(HEADER)[1] });
    }
  }

  const reviews = [];
  let current = null;

  const close = (end) => {
    if (!current) return;
    const window = main.filter(({ at }) => at >= current.at && at <= end);
    const spawned = current.agentIds.flatMap((id) => agents.get(id) ?? []);

    reviews.push({
      line: current.line,
      at: new Date(current.at).toISOString(),
      args: current.args,
      requested: current.requested,
      header: current.header,
      agents: current.agentIds.length,
      seconds: Math.round((end - current.at) / 1000),
      usage: sumUsage([...window, ...spawned]),
    });
    current = null;
  };

  for (const event of events) {
    if (event.header) {
      if (current && !current.header) current.header = event.header;
      continue;
    }

    const { block, record, at } = event;

    if (block.name === 'Skill') {
      close(at);
      if (block.input?.skill !== 'code-review') continue;
      const args = String(block.input.args ?? '').trim();
      const level = reviewLevel(args);

      current = { at, line: record.line, args, requested: LEVELS.includes(level) ? level : null, header: null, agentIds: [] };
    } else if (current && (block.name === 'Agent' || block.name === 'Task')) {
      current.agentIds.push(block.id);
    } else if (current && block.name === 'ReportFindings') {
      close(at);
    }
  }

  close(main.at(-1)?.end ?? Date.now());

  return reviews;
}

export function problems(review, maxLevel) {
  const found = [];
  if (!review.requested) found.push(`no level first ("${review.args}")`);
  else if (rank(review.requested) > rank(maxLevel)) found.push(`asked for ${review.requested}, above ${maxLevel}`);
  if (review.header && review.requested && !allowedHeaders(review.requested).includes(review.header))
    found.push(`asked for ${review.requested}, ran at ${review.header}`);
  if (review.header && !headerWithin(review.header, maxLevel)) found.push(`ran at ${review.header}`);

  return found;
}

// Subagent transcripts sit next to the session: <session>/subagents/agent-<id>.jsonl, with a .meta.json naming the
// tool use that launched it.
function subagentsOf(sessionFile) {
  const dir = join(sessionFile.replace(/\.jsonl$/, ''), 'subagents');
  const agents = new Map();
  if (!existsSync(dir)) return { agents, threads: [] };

  const threads = [];

  for (const name of readdirSync(dir).filter((file) => file.endsWith('.jsonl'))) {
    const list = responses(parseLines(readFileSync(join(dir, name), 'utf8')));

    threads.push(list);
    const metaPath = join(dir, name.replace(/\.jsonl$/, '.meta.json'));

    try {
      const meta = JSON.parse(readFileSync(metaPath, 'utf8'));
      if (meta.toolUseId) agents.set(meta.toolUseId, list);
    } catch {
      // An agent without metadata still counts toward the session's cache misses.
    }
  }

  return { agents, threads };
}

function projectFolders(explicit) {
  if (explicit) return [explicit];

  const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' });
  // Claude Code names a project folder after its path, with every / and . turned into -.
  const slug = dirname(common.trim()).replace(/[/.]/g, '-');
  const root = join(homedir(), '.claude', 'projects');
  if (!existsSync(root)) throw new BlueUsageError(`no transcripts at ${root}`);

  return readdirSync(root)
    .filter((name) => name === slug || name.startsWith(`${slug}--`))
    .map((name) => join(root, name));
}

export function scan(folders, since) {
  const sessions = [];
  const sinceMs = since ? Date.parse(since) : 0;
  if (Number.isNaN(sinceMs)) throw new BlueUsageError(`--since takes a date such as 2026-11-01, got "${since}"`);

  for (const folder of folders) {
    for (const name of readdirSync(folder).filter((file) => file.endsWith('.jsonl'))) {
      const file = join(folder, name);
      // A session last written before --since holds no review after it, so it isn't read at all.
      if (statSync(file).mtimeMs < sinceMs) continue;
      const records = parseLines(readFileSync(file, 'utf8'));
      const main = responses(records);
      const { agents, threads } = subagentsOf(file);
      const reviews = reviewsIn(records, agents, main).filter((review) => !since || review.at >= since);
      const misses = [main, ...threads].reduce((sum, list) => sum + idleCacheMisses(list), 0);
      if (reviews.length > 0 || misses > 0) sessions.push({ session: basename(name, '.jsonl'), reviews, misses });
    }
  }

  return sessions;
}

const short = (count) => (count >= 1e6 ? `${(count / 1e6).toFixed(2)}M` : `${(count / 1e3).toFixed(1)}k`);

function main(args) {
  const out = (line) => process.stdout.write(`${line}\n`);
  const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const config = JSON.parse(readFileSync(new URL('../config.json', import.meta.url), 'utf8'));
  const maxLevel = config.review.maxLevel;

  const sessions = scan(projectFolders(option('--projects')), option('--since'));
  const flagged = sessions.flatMap(({ reviews }) => reviews.filter((review) => problems(review, maxLevel).length));

  if (args.includes('--json')) {
    out(JSON.stringify(sessions, null, 2));
  } else {
    for (const { session, reviews, misses } of sessions) {
      if (reviews.length === 0) continue;
      out(`${session.slice(0, 8)}  ${misses} cache rewrites after idle gaps`);

      for (const review of reviews) {
        const { usage } = review;
        const issues = problems(review, maxLevel);

        out(
          `  ${review.at.slice(0, 16)}  /code-review ${review.args || '(no args)'} → ${review.header ?? 'no header'}` +
            `  agents ${review.agents}  ${review.seconds}s  write ${short(usage.cacheWrite)} read ${short(usage.cacheRead)}` +
            ` out ${short(usage.output)}${issues.length ? `  ⚠ ${issues.join('; ')}` : ''}`,
        );
      }
    }

    const total = sessions.reduce((sum, { reviews }) => sum + reviews.length, 0);

    out(`${total} reviews, ${flagged.length} over the cap or without a level first`);
  }

  return args.includes('--check') && flagged.length > 0 ? 1 : 0;
}

if (isMain(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    // Exit 1 means only that --check found a review over the cap, so any failure of the tool itself exits 2.
    const detail = error instanceof BlueUsageError ? error.message : (error?.stack ?? String(error));

    process.stderr.write(`blue-review-usage: ${detail}\n`);
    process.exitCode = 2;
  }
}
