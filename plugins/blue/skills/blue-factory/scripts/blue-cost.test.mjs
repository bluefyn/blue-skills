import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { estimate, loadPrices, priceUsage, recordSession, renderBlock, writeBlock } from './blue-cost.mjs';

const SCRIPT = fileURLToPath(new URL('./blue-cost.mjs', import.meta.url));
const prices = loadPrices();
const at = (minute) => new Date(Date.UTC(2026, 11, 16, 10, minute)).toISOString();

const usage = ({ input = 0, w5 = 0, w1h = 0, read = 0, output = 0, speed } = {}) => ({
  input_tokens: input,
  cache_creation_input_tokens: w5 + w1h,
  cache_creation: { ephemeral_5m_input_tokens: w5, ephemeral_1h_input_tokens: w1h },
  cache_read_input_tokens: read,
  output_tokens: output,
  ...(speed ? { speed } : {}),
});

const reply = (id, minute, model, used) =>
  JSON.stringify({ type: 'assistant', timestamp: at(minute), message: { id, model, usage: used } });

function projects(files) {
  const root = mkdtempSync(join(tmpdir(), 'blue-cost-'));

  for (const [path, lines] of Object.entries(files)) {
    const file = join(root, path);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, `${lines.join('\n')}\n`);
  }

  return root;
}

describe('recordSession', () => {
  it('adds the session once, with the time it joined', () => {
    const once = recordSession({ key: 'k' }, 's1', '2026-12-16T10:00:00Z');
    const twice = recordSession(once, 's1', '2026-12-16T11:00:00Z');

    assert.deepEqual(twice.sessions, [{ id: 's1', from: '2026-12-16T10:00:00Z' }]);
    assert.equal(twice, once);
  });

  it('changes nothing without a session id', () => {
    const state = { key: 'k' };

    assert.equal(recordSession(state, undefined, '2026-12-16T10:00:00Z'), state);
  });
});

describe('priceUsage', () => {
  it('prices cache writes by duration, reads and output per million tokens', () => {
    const { dollars } = priceUsage(prices, 'claude-opus-5-5', usage({ input: 1e6, w5: 1e6, w1h: 1e6, read: 1e6, output: 1e6 }));

    assert.deepEqual(dollars, { input: 4, cacheWrite: 13, cacheRead: 0.2, output: 20 });
  });

  it('prices fast mode at the fast rate', () => {
    const { dollars } = priceUsage(prices, 'claude-opus-5-5', usage({ input: 1e6, output: 1e6, speed: 'fast' }));

    assert.equal(dollars.input, 8);
    assert.equal(dollars.output, 40);
  });

  it('prices a Haiku 5.5 prompt over 100K tokens at the long-prompt rate', () => {
    const short = priceUsage(prices, 'claude-haiku-5-5', usage({ input: 50_000, output: 1e6 }));
    const long = priceUsage(prices, 'claude-haiku-5-5', usage({ input: 50_000, read: 60_000, output: 1e6 }));

    assert.equal(short.dollars.output, 0.5);
    assert.equal(long.dollars.output, 2.5);
  });

  it('matches a dated model id and leaves an unknown one unpriced', () => {
    assert.ok(priceUsage(prices, 'claude-haiku-4-5-20251001', usage({ output: 1e6 })).dollars);
    assert.equal(priceUsage(prices, 'gpt-9', usage({ output: 1e6 })).dollars, null);
  });
});

describe('estimate', () => {
  const root = projects({
    'proj-a/s1.jsonl': [
      reply('m0', 0, 'claude-opus-5-5', usage({ output: 1_000_000 })),
      reply('m1', 10, 'claude-opus-5-5', usage({ output: 1 })),
      reply('m1', 11, 'claude-opus-5-5', usage({ w1h: 1_000_000, output: 500_000 })),
      'not json',
    ],
    'proj-a/s1/subagents/agent-x.jsonl': [reply('m2', 12, 'claude-haiku-5-5', usage({ input: 1_000_000 }))],
    'proj-b/s2.jsonl': [reply('m3', 20, 'mystery-model', usage({ output: 42 }))],
  });

  it('counts each response once, from when the session joined, with its subagents', () => {
    const result = estimate(
      [
        { id: 's1', from: at(5) },
        { id: 's2', from: at(0) },
        { id: 'gone', from: at(0) },
      ],
      { root, prices },
    );

    assert.equal(result.responses, 3);
    assert.equal(result.subagents, 1);
    assert.deepEqual(result.found, ['s1', 's2']);
    assert.deepEqual(result.missing, ['gone']);
    assert.equal(result.tokens.output, 500_000);
    assert.equal(result.dollars.cacheWrite, 8);
    assert.equal(result.dollars.output, 10);
    assert.equal(result.dollars.input, 0.5);
    assert.deepEqual(result.unpriced, { 'mystery-model': 42 });
  });

  it('reads every copy of a session that moved folders, and counts a subagent once', () => {
    const moved = projects({
      'main-checkout/s5.jsonl': [reply('a1', 1, 'claude-opus-5-5', usage({ output: 1_000_000 }))],
      'main-checkout/s5/subagents/agent-y.jsonl': [reply('a9', 2, 'claude-opus-5-5', usage({ output: 1 }))],
      'worktree/s5.jsonl': [
        reply('a1', 1, 'claude-opus-5-5', usage({ output: 1_000_000 })),
        reply('a2', 30, 'claude-opus-5-5', usage({ output: 1_000_000 })),
      ],
      'worktree/s5/subagents/agent-y.jsonl': [reply('a9', 2, 'claude-opus-5-5', usage({ output: 1 }))],
    });
    const result = estimate([{ id: 's5', from: at(20) }], { root: moved, prices });

    assert.equal(result.responses, 1);
    assert.equal(result.dollars.output, 20);
    assert.equal(result.subagents, 1);
  });

  it('keeps unpriced tokens out of the table', () => {
    const result = estimate([{ id: 's2', from: at(0) }], { root, prices });

    assert.equal(result.tokens.output, 0);
    assert.deepEqual(result.unpriced, { 'mystery-model': 42 });
  });

  it('renders a block that names what it could not price or find', () => {
    const block = renderBlock(estimate([{ id: 's1', from: at(5) }, { id: 's2', from: at(0) }, { id: 'gone' }], { root, prices }), prices);

    assert.match(block, /^<!-- blue-cost:start -->\n## Cost\n/);
    assert.match(block, /\*\*~\$18\.50\*\*/);
    assert.match(block, /mystery-model \(42 tokens\)/);
    assert.match(block, /1 session/);
    assert.match(block, /<!-- blue-cost:end -->$/);
  });

  it('says so when no transcript was found', () => {
    const block = renderBlock(estimate([{ id: 'gone' }], { root, prices }), prices);

    assert.match(block, /No cost estimate/);
    assert.doesNotMatch(block, /\| Input/);
  });
});

describe('writeBlock', () => {
  const block = '<!-- blue-cost:start -->\n## Cost\nnew\n<!-- blue-cost:end -->';

  it('appends the block once and replaces it after that', () => {
    const first = writeBlock('## Summary\ntext\n', block);
    const second = writeBlock(first.replace('new', 'old'), block);

    assert.equal(first, `## Summary\ntext\n\n${block}\n`);
    assert.equal(second, first);
  });

  it('refuses a body with one marker or markers out of order', () => {
    assert.throws(() => writeBlock('<!-- blue-cost:start -->\n## Testing\n', block), /markers/);
    assert.throws(() => writeBlock('<!-- blue-cost:end -->\n<!-- blue-cost:start -->\n', block), /markers/);
  });
});

describe('the command', () => {
  const run = (args, env = {}) => {
    try {
      return { out: execFileSync('node', [SCRIPT, ...args], { encoding: 'utf8', env: { ...process.env, ...env } }), code: 0 };
    } catch (error) {
      return { out: `${error.stdout}${error.stderr}`, code: error.status };
    }
  };

  it('records the session in state.json and writes the block into a PR body', () => {
    const dir = mkdtempSync(join(tmpdir(), 'blue-task-'));
    const root = projects({ 'p/s9.jsonl': [reply('m9', 1, 'claude-sonnet-5-5', usage({ output: 1_000_000 }))] });
    writeFileSync(join(dir, 'state.json'), JSON.stringify({ key: 'k' }));
    writeFileSync(join(dir, 'pr-body.md'), '## Summary\n');

    assert.equal(run(['record', dir, '--from', at(0)], { CLAUDE_CODE_SESSION_ID: 's9' }).code, 0);
    assert.deepEqual(JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')).sessions, [{ id: 's9', from: at(0) }]);

    assert.equal(run(['report', '--write', join(dir, 'pr-body.md'), dir, '--projects', root]).code, 0);
    assert.match(readFileSync(join(dir, 'pr-body.md'), 'utf8'), /\*\*~\$10\.00\*\*/);
  });

  it('records nothing without a session id, and fails on a missing state file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'blue-task-'));
    writeFileSync(join(dir, 'state.json'), JSON.stringify({ key: 'k' }));

    assert.equal(run(['record', dir], { CLAUDE_CODE_SESSION_ID: '' }).code, 0);
    assert.equal(JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')).sessions, undefined);

    const missing = run(['report', join(dir, 'nope')]);
    assert.equal(missing.code, 2);
    assert.match(missing.out, /blue-cost: cannot read/);
  });
});
