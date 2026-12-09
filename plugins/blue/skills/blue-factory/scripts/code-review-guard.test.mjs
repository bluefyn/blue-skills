import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { BLOCK, capsWithin, decide } from './code-review-guard.mjs';
import { reviewLevel } from './review-levels.mjs';

const SCRIPT = fileURLToPath(new URL('./code-review-guard.mjs', import.meta.url));
const LEVELS_MODULE = fileURLToPath(new URL('./review-levels.mjs', import.meta.url));
const ROOT = fileURLToPath(new URL('../../../..', import.meta.url));

const CAPS = { maxLevel: 'medium', maxRounds: 3 };

describe('reviewLevel', () => {
  it('reads the first word, after any flags', () => {
    assert.equal(reviewLevel('medium 1660'), 'medium');
    assert.equal(reviewLevel('--fix --max-findings 5 low src/a.ts'), 'low');
    assert.equal(reviewLevel('1660 medium'), '1660');
    assert.equal(reviewLevel(''), undefined);
  });
});

describe('decide', () => {
  it('allows low and medium with the level first, under the round cap', () => {
    assert.deepEqual(decide('medium 1660', CAPS, 0), { allow: true });
    assert.deepEqual(decide('low a.ts b.ts', CAPS, 2), { allow: true });
  });

  it('blocks a target before the level, and a bare call', () => {
    assert.match(decide('1660 medium', CAPS, 0).reason, /level as the first argument/);
    assert.equal(decide(undefined, CAPS, 0).allow, false);
  });

  it('blocks levels above the cap', () => {
    for (const level of ['high', 'xhigh', 'max']) assert.match(decide(level, CAPS, 0).reason, /above the review cap/);
    assert.match(decide('ultra', CAPS, 0).reason, /above the review cap/);
  });

  it('blocks the round after the cap', () => {
    assert.match(decide('low', CAPS, 3).reason, /3 \/code-review rounds/);
  });
});

describe('capsWithin', () => {
  it('keeps a config that lowers the caps', () => {
    assert.deepEqual(capsWithin({ maxLevel: 'low', maxRounds: 1 }), { maxLevel: 'low', maxRounds: 1 });
  });

  it('falls back to the ceiling for a config that raises them or is invalid', () => {
    assert.deepEqual(capsWithin({ maxLevel: 'high', maxRounds: 4 }), CAPS);
    assert.deepEqual(capsWithin({ maxLevel: 'ultra', maxRounds: 0 }), CAPS);
    assert.deepEqual(capsWithin({ maxLevel: 'medium', maxRounds: 2.5 }), CAPS);
    assert.deepEqual(capsWithin(undefined), CAPS);
  });
});

describe('hook', () => {
  const event = (args, session = 's1') =>
    JSON.stringify({ session_id: session, cwd: ROOT, tool_name: 'Skill', tool_input: { skill: 'code-review', args } });

  const hook = (input, env) =>
    spawnSync(process.execPath, [SCRIPT], {
      input,
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_PROJECT_DIR: ROOT, ...env },
    });

  it('lets three reviews through, blocks the fourth, and counts each session apart', () => {
    const dir = mkdtempSync(join(tmpdir(), 'review-guard-'));

    try {
      const env = { TMPDIR: dir };
      for (let round = 1; round <= 3; round += 1) assert.equal(hook(event('medium'), env).status, 0);

      const fourth = hook(event('low'), env);

      assert.equal(fourth.status, BLOCK);
      assert.match(fourth.stderr, /Blocked by the review cap: This branch has had 3/);

      assert.equal(hook(event('medium', 's2'), env).status, 0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("doesn't count a blocked call, and ignores other skills and bad input", () => {
    const dir = mkdtempSync(join(tmpdir(), 'review-guard-'));

    try {
      const env = { TMPDIR: dir };

      assert.equal(hook(event('max'), env).status, BLOCK);
      for (let round = 1; round <= 3; round += 1) assert.equal(hook(event('low'), env).status, 0);

      const simplify = JSON.stringify({ session_id: 's1', tool_name: 'Skill', tool_input: { skill: 'simplify' } });

      assert.equal(hook(simplify, env).status, 0);
      assert.equal(hook('not json', env).status, 0);
      assert.equal(hook('null', env).status, 0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('holds the ceiling when .blue/config.json raises the caps', () => {
    const dir = mkdtempSync(join(tmpdir(), 'review-guard-'));

    try {
      const project = join(dir, 'project');

      mkdirSync(join(project, '.blue'), { recursive: true });
      writeFileSync(
        join(project, '.blue/config.json'),
        JSON.stringify({ review: { maxLevel: 'high', maxRounds: 4 } }),
      );

      const env = { TMPDIR: dir, CLAUDE_PROJECT_DIR: project };

      assert.equal(hook(event('high'), env).status, BLOCK);
      for (let round = 1; round <= 3; round += 1) assert.equal(hook(event('medium'), env).status, 0);
      assert.equal(hook(event('medium'), env).status, BLOCK);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // A hook that fails to load exits 1, which Claude Code doesn't treat as a block, so its imports stay minimal.
  it('imports only node built-ins and review-levels.mjs, which imports nothing', () => {
    const imports = (file) => [...readFileSync(file, 'utf8').matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]);

    assert.deepEqual(
      imports(SCRIPT).filter((source) => !source.startsWith('node:')),
      ['./review-levels.mjs'],
    );
    assert.deepEqual(imports(LEVELS_MODULE), []);
  });

  it("blocks a review when it can't keep the count, instead of letting it through uncounted", () => {
    const result = hook(event('medium'), { TMPDIR: '/dev/null/no-such-dir' });

    assert.equal(result.status, BLOCK);
    assert.match(result.stderr, /couldn't be checked/);
  });
});
