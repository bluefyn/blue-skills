// The compliance skills' own rules. `npm test` runs this with the marketplace rules.
//
// - Every eval assertion has a tier and an error code from answer/references/acceptance-criteria.md, and the grader
//   with the same text carries the tier's weight. One assertion, one grader.
// - Every relative path a SKILL.md names in backticks (references/…, scripts/…, ../<skill>/…) exists.
// - lint_pack.py finds the defects planted in auditor-review's test pack, and passes a clean pack.
// - eval_summary.py applies the pass bar: no critical assertion failed or unsure, and a mean score of at least 0.90.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const PLUGIN = dirname(fileURLToPath(import.meta.url));
const SKILLS = join(PLUGIN, 'skills');
const EVALS = join(PLUGIN, 'evals');
const SCRIPTS = join(SKILLS, 'answer/scripts');
const WEIGHTS = { critical: 5, major: 3, minor: 1 };
const criteria = readFileSync(join(SKILLS, 'answer/references/acceptance-criteria.md'), 'utf8');
const codes = new Set([...criteria.matchAll(/^\| ([CMN]\d+) \|/gm)].map((m) => m[1]));

// evals/<skill>/<case>: `claude plugin eval` won't read eval cases inside skills/.
const cases = readdirSync(EVALS).filter((skill) => existsSync(join(SKILLS, skill))).flatMap((skill) => {
  const dir = join(EVALS, skill);
  return readdirSync(dir).map((name) => join(dir, name)).filter((p) => statSync(p).isDirectory() && existsSync(join(p, 'case.yaml')));
});

const python = spawnSync('python3', ['--version']).status === 0;
const py = (script, args) => spawnSync('python3', ['-I', join(SCRIPTS, script), ...args], { encoding: 'utf8' });

describe('compliance evals', () => {
  it('has cases to check', () => assert.ok(cases.length >= 5));

  for (const dir of cases) {
    const name = dir.split('/').slice(-2).join('/');
    it(`${name}: every assertion has a tier and a known error code`, () => {
      const spec = JSON.parse(readFileSync(join(dir, 'jev-checks.json'), 'utf8'));
      for (const a of spec.assertions) {
        assert.ok(a.tier in WEIGHTS, `no tier: ${a.text}`);
        assert.ok(codes.has(a.error), `unknown error code ${a.error}: ${a.text}`);
        const tier = { C: 'critical', M: 'major', N: 'minor' }[a.error[0]];
        assert.equal(a.tier, tier, `${a.error} is ${tier}, not ${a.tier}: ${a.text}`);
      }
    });

    it(`${name}: one grader per assertion, weighted by its tier`, () => {
      const spec = JSON.parse(readFileSync(join(dir, 'jev-checks.json'), 'utf8'));
      const graders = readdirSync(join(dir, 'graders')).map((file) => {
        const [front, text] = readFileSync(join(dir, 'graders', file), 'utf8').split('\n---\n');
        return { file, text: text.trim(), weight: Number(/^weight: (\d+)$/m.exec(front)?.[1]) };
      });
      assert.equal(graders.length, spec.assertions.length);
      for (const a of spec.assertions) {
        const grader = graders.find((g) => g.text === a.text);
        assert.ok(grader, `no grader for: ${a.text}`);
        assert.equal(grader.weight, WEIGHTS[a.tier], `${grader.file}: weight should be ${WEIGHTS[a.tier]} (${a.tier})`);
      }
    });
  }
});

describe('compliance skill paths', () => {
  for (const skill of readdirSync(SKILLS)) {
    it(`${skill}: every path its SKILL.md names exists`, () => {
      const text = readFileSync(join(SKILLS, skill, 'SKILL.md'), 'utf8');
      const paths = [...text.matchAll(/`((?:\.\.\/[\w-]+\/)?(?:references|scripts)\/[\w.-]+|\.\.\/[\w-]+\/SKILL\.md)`/g)];
      assert.ok(paths.length > 0);
      for (const [, path] of paths) assert.ok(existsSync(join(SKILLS, skill, path)), `${skill}: ${path} does not exist`);
    });
  }
});

describe('lint_pack.py', { skip: !python && 'python3 is not installed' }, () => {
  it('finds the defects planted in the auditor-review test pack', () => {
    const run = py('lint_pack.py', [join(EVALS, 'auditor-review/catches-planted-defects/files/pack')]);
    assert.equal(run.status, 1, run.stderr);
    assert.match(run.stdout, /fail {2}placeholder .*OPS-14/s);
    assert.match(run.stdout, /fail {2}missing-file .*item6\/item6-vendor-review\.pdf/);
  });

  it('passes a clean pack and checks question coverage', () => {
    const pack = mkdtempSync(join(tmpdir(), 'pack-'));
    mkdirSync(join(pack, 'item1'));
    writeFileSync(join(pack, 'item1/item1-config.txt'), 'x');
    writeFileSync(
      join(pack, '00-replies.md'),
      '# Replies\n\n## 1. Encryption\n\n| Store | Encrypted |\n| --- | --- |\n| Database | Yes |\n\nRecord: item1/item1-config.txt\n',
    );
    writeFileSync(join(pack, 'questions.md'), 'Q1. Is data encrypted?\n');
    const clean = py('lint_pack.py', [pack, '--questions', join(pack, 'questions.md')]);
    assert.equal(clean.status, 0, clean.stdout);

    writeFileSync(join(pack, 'questions.md'), 'Q1. Is data encrypted?\nQ2. Where is it stored?\n');
    const short = py('lint_pack.py', [pack, '--questions', join(pack, 'questions.md')]);
    assert.equal(short.status, 1);
    assert.match(short.stdout, /fail {2}coverage/);
  });
});

describe('eval_summary.py', { skip: !python && 'python3 is not installed' }, () => {
  const run = (dir, caseName, score, critical) => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'jev-grading.json'), JSON.stringify({ case: caseName, score, critical_not_passed: critical }));
    return dir;
  };

  it('passes a case only with no critical miss and a mean score of at least 0.90', () => {
    const root = mkdtempSync(join(tmpdir(), 'runs-'));
    const good = [1, 2, 3].map((n) => run(join(root, `good-${n}`), 'good', 0.95, []));
    assert.equal(py('eval_summary.py', good).status, 0);

    const missed = [...good.slice(0, 2), run(join(root, 'miss'), 'good', 1, ['Deviation disclosed'])];
    const out = py('eval_summary.py', missed);
    assert.equal(out.status, 1);
    assert.match(out.stdout, /critical: Deviation disclosed/);

    const low = [1, 2, 3].map((n) => run(join(root, `low-${n}`), 'low', 0.85, []));
    assert.equal(py('eval_summary.py', low).status, 1);
  });
});

describe('jev_review.py judge', { skip: !python && 'python3 is not installed' }, () => {
  // Scores Jev returned for a pack whose reply said all 15 devices were in MDM when the record showed 4.
  const judge = (a, hasRecords = true) => {
    const code = `import json, sys; sys.path.insert(0, sys.argv[2]); from jev_review import judge; print(json.dumps(judge(json.loads(sys.argv[1]), 1, ${hasRecords ? 'True' : 'False'})))`;
    const dir = join(SKILLS, 'auditor-review/scripts');
    const out = spawnSync('python3', ['-I', '-c', code, JSON.stringify(a), dir], { encoding: 'utf8' });
    assert.equal(out.status, 0, out.stderr);
    return JSON.parse(out.stdout);
  };

  it('flags an unsupported claim even when Jev is unsure it is a claim', () => {
    assert.deepEqual(judge({ claim__1: 0.6, promise__1: 0.14, supported__1: 0.01 }), [['claim not in records 0.01'], null]);
  });

  it('skips the records check only for a sure "not a claim" or a promise', () => {
    assert.deepEqual(judge({ claim__1: 0.1, promise__1: 0.1, supported__1: 0.01 }), [[], null]);
    assert.deepEqual(judge({ claim__1: 0.9, promise__1: 0.86, supported__1: 0.05 }), [['promise 0.86'], null]);
    assert.deepEqual(judge({ claim__1: 0.9, promise__1: 0.1, supported__1: 0.5 }), [[], 0.5]);
    assert.deepEqual(judge({ claim__1: 0.9, promise__1: 0.1 }, false), [[], null]);
  });
});
