import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  CEILING,
  checkConfig,
  checkRepo,
  checkReviewCalls,
  checkRules,
  checkTierTable,
  exploreShip,
  reviewCalls,
  simulateReviews,
  simulateShip,
} from './blue-contract.mjs';

const SCRIPT = fileURLToPath(new URL('./blue-contract.mjs', import.meta.url));
const SHIPPED = JSON.parse(readFileSync(new URL('../config.json', import.meta.url), 'utf8'));

function config(review = {}, rest = {}) {
  return {
    retries: { spec: 3, task: 3, verify: 3, ship: 2, babysit: 5 },
    review: {
      levelByTier: { minor: 'low', mid: 'medium', critical: 'medium' },
      maxLevel: 'medium',
      repeatLevel: 'low',
      maxRounds: 3,
      ...review,
    },
    waits: { reviewMinutes: 30, checkMinutes: 40, ciWatchMinutes: 45, prWatchMinutes: 480 },
    ...rest,
  };
}

const pass = () => 'pass';

// A ship run where everything works, with overrides for the step under test.
function shipStubs(overrides = {}) {
  return {
    questions: 0,
    check: pass,
    securityAgent: () => 'report',
    header: 'high',
    tier: 'mid',
    review: () => 0,
    security: () => 0,
    hold: false,
    commit: pass,
    push: pass,
    ...overrides,
  };
}

describe('checkConfig', () => {
  it('accepts the shipped config', () => {
    assert.deepEqual(checkConfig(SHIPPED), []);
  });

  it('rejects a maxLevel above the ceiling', () => {
    assert.match(checkConfig(config({ maxLevel: 'high' })).join('\n'), /above the ceiling "medium"/);
  });

  it('rejects a tier level above maxLevel', () => {
    const errors = checkConfig(config({ levelByTier: { minor: 'low', mid: 'medium', critical: 'high' } }));

    assert.match(errors.join('\n'), /levelByTier.critical "high" is above review.maxLevel/);
  });

  it(`rejects more than ${CEILING.maxRounds} rounds, and zero`, () => {
    assert.match(checkConfig(config({ maxRounds: CEILING.maxRounds + 1 })).join('\n'), /maxRounds/);
    assert.match(checkConfig(config({ maxRounds: 0 })).join('\n'), /maxRounds/);
  });

  it('rejects a second pass above maxLevel and a missing wait limit', () => {
    const errors = checkConfig(config({ repeatLevel: 'max' }, { waits: { reviewMinutes: 30 } }));

    assert.match(errors.join('\n'), /repeatLevel "max" is above/);
    assert.match(errors.join('\n'), /waits.ciWatchMinutes/);
    assert.match(errors.join('\n'), /waits.prWatchMinutes/);
  });

  it('rejects a config with no review block', () => {
    assert.deepEqual(checkConfig({ retries: {} }), ['config.json has no "review" block']);
  });
});

describe('reviewCalls', () => {
  it('reads the first word as the level and skips bare names and counter-examples', () => {
    const text = [
      'run `/code-review` on the change',
      '`/code-review medium 1660`, never `/code-review 1660 medium`.',
      '`/code-review low <file> <file> …`',
      'Start with `/code-review medium: 3 found, 2 fixed`',
    ].join('\n');

    assert.deepEqual(
      reviewCalls(text).map(({ line, level }) => [line, level]),
      [
        [2, 'medium'],
        [3, 'low'],
        [4, 'medium'],
      ],
    );
  });
});

describe('checkReviewCalls', () => {
  it('flags a target before the level', () => {
    assert.match(checkReviewCalls('a.md', 'run `/code-review 1660 medium`', 'medium')[0], /doesn't start with a level/);
  });

  it('flags levels above the cap, with or without the slash, once each', () => {
    const errors = checkReviewCalls('a.md', '| `critical` | `/code-review max` |\ncode-review high 3 found', 'medium');

    assert.equal(errors.length, 2);
    assert.match(errors[0], /a.md:1: `\/code-review max` is above/);
    assert.match(errors[1], /a.md:2: "code-review high" is above/);
  });

  it('accepts low and medium', () => {
    assert.deepEqual(checkReviewCalls('a.md', '`/code-review low`, `/code-review medium 1660`', 'medium'), []);
  });
});

describe('checkTierTable', () => {
  const table = (critical) =>
    `| \`minor\` | \`/code-review low\` |\n| \`mid\` | \`/code-review medium\` |\n| \`critical\` | \`/code-review ${critical}\` |`;

  it('passes when the table matches the config', () => {
    assert.deepEqual(checkTierTable(table('medium'), config().review.levelByTier), []);
  });

  it('fails when a row disagrees with the config or is missing', () => {
    assert.match(checkTierTable(table('high'), config().review.levelByTier)[0], /critical` at high, config says medium/);
    assert.match(checkTierTable('', config().review.levelByTier)[0], /no `minor` row/);
  });
});

describe('checkRules', () => {
  const rules = [{ file: 'x.md', includes: ['review.maxRounds'], excludes: [/\/loop\b/], why: 'test' }];

  it('reports a missing line and a forbidden one with its line number', () => {
    const errors = checkRules(() => 'intro\nor /loop 30m /blue:babysit-pr', rules);

    assert.deepEqual(errors, ['x.md: missing "review.maxRounds" (test)', 'x.md:2: matches /\\/loop\\b/ (test)']);
  });
});

describe('simulateReviews', () => {
  it('stops after one round when the review comes back clean', () => {
    const run = simulateReviews(config(), { tier: 'mid', inBlue: true, review: () => 0 });

    assert.deepEqual(run, { runs: ['medium'], outcome: 'clean' });
  });

  it('runs the second pass at the repeat level once the fixes come back clean', () => {
    const run = simulateReviews(config(), { tier: 'critical', inBlue: false, review: (_, round) => (round === 1 ? 2 : 0) });

    assert.deepEqual(run, { runs: ['medium', 'low'], outcome: 'clean' });
  });

  it('stops a run outside BLUE after a second pass that still finds bugs', () => {
    const run = simulateReviews(config(), { tier: 'mid', inBlue: false, review: () => 1 });

    assert.deepEqual(run, { runs: ['medium', 'low'], outcome: 'stopped' });
  });

  it('escalates a /blue run at the round cap when the review never comes back clean', () => {
    const run = simulateReviews(config(), { tier: 'critical', inBlue: true, review: () => 1 });

    assert.deepEqual(run, { runs: ['medium', 'low', 'low'], outcome: 'escalated' });
  });

  it('never goes past maxRounds, however many ship retries there are', () => {
    const generous = config({ maxRounds: 2 }, { retries: { verify: 3, ship: 50, babysit: 5 } });
    const run = simulateReviews(generous, { tier: 'mid', inBlue: true, review: () => 1 });

    assert.equal(run.runs.length, 2);
    assert.equal(run.outcome, 'escalated');
  });
});

describe('simulateShip', () => {
  it('ships when every step passes, with one medium review', () => {
    const run = simulateShip(config(), shipStubs());

    assert.equal(run.state, 'shipped');
    assert.deepEqual(
      run.trace.filter((name) => name.startsWith('review')),
      ['review medium'],
    );
  });

  it('waits only for a preflight question, the push gate or a re-ship only the user can settle', () => {
    assert.deepEqual(simulateShip(config(), shipStubs({ questions: 2 })).trace, []);
    assert.equal(simulateShip(config(), shipStubs({ questions: 2 })).state, 'waiting');
    assert.equal(simulateShip(config(), shipStubs({ hold: true })).why, 'push gate');
    assert.equal(simulateShip(config(), shipStubs({ pr: 'open', review: () => 1 })).why, 're-ship out of review rounds');

    const closed = simulateShip(config(), shipStubs({ pr: 'closed' }));

    assert.deepEqual([closed.state, closed.why, closed.trace], ['waiting', 'PR closed without merging', []]);
  });

  it('ends a re-ship of a merged PR without checking or pushing anything', () => {
    const run = simulateShip(config(), shipStubs({ pr: 'merged' }));

    assert.deepEqual([run.state, run.trace], ['shipped', []]);
  });

  it('blocks instead of looping when a step never passes', () => {
    const fail = () => 'fail';

    assert.equal(simulateShip(config(), shipStubs({ check: fail })).why, 'a check keeps failing');
    assert.equal(simulateShip(config(), shipStubs({ securityAgent: () => 'timeout' })).why, 'the security review timed out twice');
    assert.equal(simulateShip(config(), shipStubs({ header: 'max' })).why, 'a review ran above its cap');
    assert.equal(simulateShip(config(), shipStubs({ review: () => 1 })).why, 'review rounds used up');
    assert.equal(simulateShip(config(), shipStubs({ security: () => 1 })).why, 'a security finding stays open');
    assert.equal(simulateShip(config(), shipStubs({ commit: fail })).why, 'the pre-commit hook keeps failing');
    assert.equal(simulateShip(config(), shipStubs({ push: fail })).why, 'push or PR creation failed twice');
  });

  it('reports a loop when a cap is missing, instead of hanging', () => {
    const run = simulateShip(config({}, { retries: { verify: Infinity, ship: 2 } }), shipStubs({ check: () => 'fail' }));

    assert.equal(run.state, 'loop');
  });
});

describe('exploreShip', () => {
  it('ends every path of the shipped config in shipped, blocked or waiting', () => {
    const { paths, counts, problems, longest } = exploreShip(SHIPPED);

    assert.deepEqual(problems, []);
    assert.equal(counts.shipped + counts.blocked + counts.waiting, paths);
    assert.ok(counts.shipped > 0 && counts.blocked > 0 && counts.waiting > 0);
    assert.ok(longest <= 20, `longest path ${longest} steps`);
  });

  it('flags paths that loop when a retry cap is unbounded', () => {
    const { problems } = exploreShip(config({}, { retries: { verify: 3, ship: Infinity, babysit: 5 } }));

    assert.ok(problems.some((line) => line.includes('loop')));
  });
});

describe('the repo', () => {
  it('keeps the contract: levels at or below medium, capped rounds, timed waits, every ship path ends', () => {
    const { errors, bounds } = checkRepo();

    assert.deepEqual(errors, []);
    assert.equal(bounds.reviewRounds, 3);
  });

  it('prints the paths and bounds and exits 0 from the CLI', () => {
    const output = execFileSync(process.execPath, [SCRIPT], { encoding: 'utf8' });

    assert.match(output, /^ok: \d+ \/blue:ship paths from \d+ combinations, every one ends/);
    assert.match(output, /at most 3 \/code-review rounds/);
    assert.match(output, /5 babysit rounds that write to GitHub; a babysit watch ends after 45 min while checks run and 480 min on a quiet PR/);
  });
});
