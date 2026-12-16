#!/usr/bin/env node
// What the agent work on a BLUE task cost, estimated offline from Claude Code's transcripts at the API list prices
// in ../prices.json (no model calls). blue-ship puts the result in the PR description.
//
// Usage:
//   node blue-cost.mjs record .blue/<key> [--from <ISO time>]
//   node blue-cost.mjs report .blue/<key> [--write <pr-body.md>] [--json] [--projects <dir>]
//
// record adds the running session ($CLAUDE_CODE_SESSION_ID) to state.json's `sessions`, once, with the time it joined
// the task (now, or --from); without that variable (another host) it does nothing. report prices those sessions' API responses from
// that time on, their subagents included, and prints the Cost block; --write puts the block into the PR body,
// replacing an earlier one. Exit 2 when the tool itself fails.

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { isMain } from './is-main.mjs';
import { parseLines, responses } from './blue-review-usage.mjs';

const START = '<!-- blue-cost:start -->';
const END = '<!-- blue-cost:end -->';
const CLASSES = ['input', 'cacheWrite', 'cacheRead', 'output'];
const LABELS = { input: 'Input', cacheWrite: 'Cache write', cacheRead: 'Cache read', output: 'Output' };

class BlueCostError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = 'BlueCostError';
  }
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new BlueCostError(`cannot read ${path}`, { cause: error });
  }
}

export function loadPrices(path = new URL('../prices.json', import.meta.url)) {
  return readJson(path);
}

export function recordSession(state, id, now) {
  if (!id || state.sessions?.some((session) => session.id === id)) return state;

  return { ...state, sessions: [...(state.sessions ?? []), { id, from: now }] };
}

// A transcript can name a dated or suffixed id (claude-haiku-4-5-20251001, claude-opus-5-5[1m]).
function rateCard(prices, model) {
  const bare = String(model ?? '').replace(/\[.*\]$/, '');

  return prices.models[bare] ?? prices.models[bare.replace(/-\d{8}$/, '')] ?? null;
}

const zero = () => Object.fromEntries(CLASSES.map((name) => [name, 0]));

export function priceUsage(prices, model, usage) {
  const write1h = usage.cache_creation?.ephemeral_1h_input_tokens ?? 0;
  const write5m = Math.max(0, (usage.cache_creation_input_tokens ?? 0) - write1h);
  const tokens = {
    input: usage.input_tokens ?? 0,
    cacheWrite: write5m + write1h,
    cacheRead: usage.cache_read_input_tokens ?? 0,
    output: usage.output_tokens ?? 0,
  };

  const card = rateCard(prices, model);
  const fast = usage.speed === 'fast';
  if (!card || (fast && !card.fast)) return { tokens, dollars: null };

  const prompt = tokens.input + tokens.cacheWrite + tokens.cacheRead;
  const rate = card.long && prompt > card.longAbove ? card.long : card;
  const times = fast ? card.fast : 1;
  const per = (count, price) => (count * price * times) / 1e6;

  return {
    tokens,
    dollars: {
      input: per(tokens.input, rate.input),
      cacheWrite: per(write5m, rate.cacheWrite5m) + per(write1h, rate.cacheWrite1h),
      cacheRead: per(tokens.cacheRead, rate.cacheRead),
      output: per(tokens.output, rate.output),
    },
  };
}

// A session that changes folder (EnterWorktree) is copied into the new project folder and goes on there, leaving a
// stale copy behind, so every copy is read and each response is counted once by its message id.
function transcriptsOf(id, root) {
  const files = { main: [], subagents: new Map() };

  for (const folder of existsSync(root) ? readdirSync(root) : []) {
    const main = join(root, folder, `${id}.jsonl`);
    if (!existsSync(main)) continue;
    files.main.push(main);

    const dir = join(root, folder, id, 'subagents');
    for (const name of existsSync(dir) ? readdirSync(dir).filter((file) => file.endsWith('.jsonl')) : [])
      files.subagents.set(name, [...(files.subagents.get(name) ?? []), join(dir, name)]);
  }

  return files.main.length ? files : null;
}

export function estimate(sessions, { root = join(homedir(), '.claude', 'projects'), prices = loadPrices() } = {}) {
  const result = {
    found: [],
    missing: [],
    subagents: 0,
    responses: 0,
    tokens: zero(),
    dollars: zero(),
    models: {},
    unpriced: {},
  };
  const seen = new Set();

  for (const { id, from } of sessions ?? []) {
    const files = transcriptsOf(id, root);
    if (!files) {
      result.missing.push(id);
      continue;
    }

    result.found.push(id);
    result.subagents += files.subagents.size;
    const fromMs = from ? Date.parse(from) : 0;

    for (const file of [...files.main, ...[...files.subagents.values()].flat()]) {
      for (const response of responses(parseLines(readFileSync(file, 'utf8')))) {
        if (response.at < fromMs || seen.has(response.id)) continue;
        seen.add(response.id);

        const { tokens, dollars } = priceUsage(prices, response.model, response.usage);
        const count = CLASSES.reduce((sum, name) => sum + tokens[name], 0);
        if (count === 0) continue;

        result.responses += 1;

        if (!dollars) {
          const label = response.usage.speed === 'fast' ? `${response.model} (fast)` : String(response.model);
          result.unpriced[label] = (result.unpriced[label] ?? 0) + count;
          continue;
        }

        const cost = CLASSES.reduce((sum, name) => sum + dollars[name], 0);
        for (const name of CLASSES) {
          result.tokens[name] += tokens[name];
          result.dollars[name] += dollars[name];
        }
        result.models[response.model] = (result.models[response.model] ?? 0) + cost;
      }
    }
  }

  return result;
}

const money = (value) => (value > 0 && value < 0.01 ? '<$0.01' : `$${value.toFixed(2)}`);
const count = (value) =>
  value >= 1e9 ? `${(value / 1e9).toFixed(2)}B` : value >= 1e6 ? `${(value / 1e6).toFixed(1)}M` : value >= 1e3 ? `${(value / 1e3).toFixed(1)}k` : `${value}`;
const share = (part, whole) => (whole === 0 ? '0%' : part / whole < 0.01 && part > 0 ? '<1%' : `${Math.round((part / whole) * 100)}%`);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function renderBlock(result, prices) {
  const lines = [START, '## Cost', ''];
  const footer = `<sub>Estimated from Claude Code transcripts at Anthropic API list prices (checked ${prices.checked}). A Claude subscription bills differently, and work on other hosts isn't counted.</sub>`;

  if (result.found.length === 0) {
    const why = result.missing.length
      ? `no Claude Code transcript was found on this machine for the ${plural(result.missing.length, 'session')} recorded for this task`
      : 'no Claude Code session was recorded for this task';
    lines.push(`No cost estimate: ${why}.`, '', footer, END);

    return lines.join('\n');
  }

  const total = CLASSES.reduce((sum, name) => sum + result.dollars[name], 0);
  const tokens = CLASSES.reduce((sum, name) => sum + result.tokens[name], 0);
  const helpers = result.subagents ? ` and ${plural(result.subagents, 'subagent')}` : '';

  lines.push(
    `**~${money(total)}** for the agent work on this PR until this estimate: ${count(tokens)} tokens, ${plural(result.responses, 'API response')}, ${plural(result.found.length, 'session')}${helpers}.`,
    '',
    '| | Tokens | Cost | Share |',
    '|---|---:|---:|---:|',
    ...CLASSES.map(
      (name) => `| ${LABELS[name]} | ${count(result.tokens[name])} | ${money(result.dollars[name])} | ${share(result.dollars[name], total)} |`,
    ),
    '',
  );

  const models = Object.entries(result.models).sort((a, b) => b[1] - a[1]);
  if (models.length > 1) lines.push(`By model: ${models.map(([model, cost]) => `${model} ${money(cost)}`).join(' · ')}`, '');

  const unpriced = Object.entries(result.unpriced);
  if (unpriced.length)
    lines.push(`Not priced, so not in the total: ${unpriced.map(([model, n]) => `${model} (${count(n)} tokens)`).join(', ')}.`, '');

  if (result.missing.length)
    lines.push(`Not counted: ${plural(result.missing.length, 'session')} whose transcript isn't on this machine.`, '');

  lines.push(footer, END);

  return lines.join('\n');
}

export function writeBlock(body, block) {
  const start = body.indexOf(START);
  const end = start === -1 ? -1 : body.indexOf(END, start);
  const markers = body.split(START).length + body.split(END).length - 2;

  // A body that lost one marker would have text between them replaced, so it is fixed by hand first.
  if (markers === 2 && end !== -1) return `${body.slice(0, start)}${block}${body.slice(end + END.length)}`;
  if (markers !== 0) throw new BlueCostError(`the cost block's markers in the PR body are broken: keep exactly one ${START} and one ${END} after it`);

  return `${body.replace(/\s*$/, '')}\n\n${block}\n`;
}

function main(args) {
  const out = (line) => process.stdout.write(`${line}\n`);
  const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const valued = new Set(['--write', '--projects', '--from']);
  const [command, dir] = args.filter((arg, index) => !arg.startsWith('--') && !valued.has(args[index - 1]));
  if (!['record', 'report'].includes(command) || !dir) throw new BlueCostError('usage: blue-cost.mjs record|report .blue/<key> [--write <file>] [--json] [--projects <dir>]');

  const statePath = join(dir, 'state.json');
  const state = readJson(statePath);

  if (command === 'record') {
    const from = option('--from') ?? new Date().toISOString();
    if (Number.isNaN(Date.parse(from))) throw new BlueCostError(`--from takes an ISO time such as 2026-12-16T10:00:00Z, got "${from}"`);
    const next = recordSession(state, process.env.CLAUDE_CODE_SESSION_ID, from);
    if (next !== state) writeFileSync(statePath, `${JSON.stringify(next, null, 2)}\n`);
    out(next === state ? 'blue-cost: nothing to record' : `blue-cost: recorded session ${next.sessions.at(-1).id}`);

    return 0;
  }

  const prices = loadPrices();
  const result = estimate(state.sessions, { root: option('--projects'), prices });

  if (args.includes('--json')) {
    out(JSON.stringify(result, null, 2));

    return 0;
  }

  const block = renderBlock(result, prices);
  const target = option('--write');

  if (target) {
    const body = existsSync(target) ? readFileSync(target, 'utf8') : '';
    writeFileSync(target, writeBlock(body, block));
  }

  out(block);

  return 0;
}

if (isMain(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    const detail = error instanceof BlueCostError ? error.message : (error?.stack ?? String(error));

    process.stderr.write(`blue-cost: ${detail}\n`);
    process.exitCode = 2;
  }
}
