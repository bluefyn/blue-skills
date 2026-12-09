import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { idleCacheMisses, problems, responses, reviewsIn, scan } from './blue-review-usage.mjs';

const SCRIPT = fileURLToPath(new URL('./blue-review-usage.mjs', import.meta.url));

const at = (minutes) => new Date(Date.UTC(2026, 10, 1, 12, 0) + minutes * 60_000).toISOString();

const usage = (write, read, output = 100) => ({
  input_tokens: 10,
  cache_creation_input_tokens: write,
  cache_read_input_tokens: read,
  output_tokens: output,
});

const reply = (id, minutes, content, tokens = usage(1000, 50_000)) => ({
  type: 'assistant',
  timestamp: at(minutes),
  message: { id, usage: tokens, content },
});

const toolUse = (id, name, input = {}) => ({ type: 'tool_use', id, name, input });

const header = (minutes, level) => ({
  type: 'user',
  timestamp: at(minutes),
  message: { content: [{ type: 'text', text: `\`${level} effort → recipe\`\n\nYou are reviewing…` }] },
});

const lines = (records) => records.map((record) => JSON.stringify(record)).join('\n');

describe('responses', () => {
  it('keeps one entry per message id, with the last usage', () => {
    const list = responses([
      reply('m1', 0, [], usage(1, 1)),
      reply('m1', 1, [], usage(500, 9000)),
      { type: 'api-request-blob', timestamp: at(2), message: { id: 'm2', usage: usage(1, 1) } },
    ]);

    assert.equal(list.length, 1);
    assert.equal(list[0].usage.cache_creation_input_tokens, 500);
  });
});

describe('reviewsIn', () => {
  it('reads an inline medium review that printed the high header', () => {
    const records = [
      reply('m1', 0, [toolUse('s1', 'Skill', { skill: 'code-review', args: 'medium' })]),
      header(0.1, 'high'),
      reply('m2', 1, [{ type: 'text', text: 'reviewing' }], usage(2000, 300_000, 4000)),
      reply('m3', 2, [toolUse('r1', 'ReportFindings', { findings: [] })], usage(0, 310_000, 500)),
      reply('m4', 30, [{ type: 'text', text: 'later work' }], usage(9_999_999, 0)),
    ];

    const [review] = reviewsIn(records);

    assert.equal(review.requested, 'medium');
    assert.equal(review.header, 'high');
    assert.equal(review.agents, 0);
    assert.equal(review.seconds, 120);
    assert.equal(review.usage.calls, 3);
    assert.equal(review.usage.cacheWrite, 3000);
    assert.deepEqual(problems(review, 'medium'), []);
  });

  it('flags a level after the target, the max header, and counts the agents with their tokens', () => {
    const records = [
      reply('m1', 0, [toolUse('s1', 'Skill', { skill: 'code-review', args: '1660 medium' })]),
      header(0.1, 'max'),
      reply('m2', 1, [toolUse('a1', 'Agent'), toolUse('a2', 'Agent')]),
      reply('m3', 40, [toolUse('r1', 'ReportFindings')]),
    ];
    const agents = new Map([['a1', [{ at: 0, end: 0, usage: usage(70_000, 0, 2000) }]]]);

    const [review] = reviewsIn(records, agents);

    assert.equal(review.requested, null);
    assert.equal(review.agents, 2);
    assert.equal(review.usage.cacheWrite, 1000 * 3 + 70_000);
    assert.deepEqual(problems(review, 'medium'), ['no level first ("1660 medium")', 'ran at max']);
  });

  it('ends a review at the next Skill call and ignores other skills', () => {
    const records = [
      reply('m1', 0, [toolUse('s1', 'Skill', { skill: 'code-review', args: 'low' })]),
      header(0.1, 'low'),
      reply('m2', 5, [toolUse('s2', 'Skill', { skill: 'simplify' })]),
      reply('m3', 6, [toolUse('a1', 'Agent')]),
    ];

    const reviews = reviewsIn(records);

    assert.equal(reviews.length, 1);
    assert.equal(reviews[0].agents, 0);
    assert.equal(reviews[0].seconds, 300);
  });
});

describe('problems', () => {
  it('flags a medium review that ran at xhigh and a review asked for above the cap', () => {
    assert.deepEqual(problems({ args: 'medium', requested: 'medium', header: 'xhigh' }, 'medium'), [
      'asked for medium, ran at xhigh',
      'ran at xhigh',
    ]);
    assert.deepEqual(problems({ args: 'high', requested: 'high', header: 'high' }, 'medium'), [
      'asked for high, above medium',
    ]);
  });
});

describe('idleCacheMisses', () => {
  it('counts a request that rewrote its cache after more than five idle minutes', () => {
    const list = [
      { at: 0, end: 0, usage: usage(5000, 0) },
      { at: 4 * 60_000, end: 4 * 60_000, usage: usage(10, 5000) },
      { at: 20 * 60_000, end: 20 * 60_000, usage: usage(6000, 0) },
      { at: 40 * 60_000, end: 40 * 60_000, usage: usage(10, 6000) },
    ];

    assert.equal(idleCacheMisses(list), 1);
  });
});

describe('scan and CLI', () => {
  it('reads a project folder with a subagent transcript and prints one line per review', () => {
    const folder = mkdtempSync(join(tmpdir(), 'blue-usage-'));

    try {
      writeFileSync(
        join(folder, 'abcd1234.jsonl'),
        lines([
          reply('m1', 0, [toolUse('s1', 'Skill', { skill: 'code-review', args: 'max' })]),
          header(0.1, 'max'),
          reply('m2', 1, [toolUse('a1', 'Agent')]),
          reply('m3', 3, [toolUse('r1', 'ReportFindings')]),
        ]),
      );
      mkdirSync(join(folder, 'abcd1234', 'subagents'), { recursive: true });
      writeFileSync(join(folder, 'abcd1234', 'subagents', 'agent-x.jsonl'), lines([reply('s1', 2, [], usage(40_000, 0))]));
      writeFileSync(join(folder, 'abcd1234', 'subagents', 'agent-x.meta.json'), JSON.stringify({ toolUseId: 'a1' }));

      const [session] = scan([folder]);

      assert.equal(session.reviews[0].usage.cacheWrite, 1000 * 3 + 40_000);

      let failed;

      try {
        execFileSync(process.execPath, [SCRIPT, '--projects', folder, '--check'], { encoding: 'utf8' });
      } catch (error) {
        failed = error;
      }

      assert.equal(failed?.status, 1);
      assert.match(failed.stdout, /\/code-review max → max {2}agents 1 .*asked for max, above medium/);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it('exits 2, not the 1 of a review over the cap, when the tool itself fails', () => {
    for (const args of [['--projects', join(tmpdir(), 'no-such-folder-xyz')], ['--since', 'yesterday']]) {
      const result = spawnSync(process.execPath, [SCRIPT, ...args, '--check'], { encoding: 'utf8' });

      assert.equal(result.status, 2, result.stderr);
      assert.match(result.stderr, /^blue-review-usage: /);
    }
  });
});
