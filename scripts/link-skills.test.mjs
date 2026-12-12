import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const temp = realpathSync(mkdtempSync(join(tmpdir(), 'blue skills ')));
after(() => rmSync(temp, { recursive: true, force: true }));
const link = (...args) => spawnSync('bash', [join(root, 'scripts/link-skills.sh'), ...args], {
  env: { ...process.env, HOME: temp }, encoding: 'utf8',
});
const skills = (plugin) => readdirSync(join(root, 'plugins', plugin, 'skills')).filter(name => !name.startsWith('.'));
const target = join(temp, '.agents/skills');

it('links the full catalog, including both standalone BLUE commands', () => {
  const result = link();
  assert.equal(result.status, 0, result.stderr);
  const plugins = ['blue', 'marketing', 'compliance', 'writing'];
  assert.deepEqual(readdirSync(target).sort(), plugins.flatMap(skills).sort());
  for (const name of ['blue-status', 'blue-yolo']) {
    assert.equal(realpathSync(join(target, name)), join(root, 'plugins/blue/skills', name));
  }
});

it('includes writing, preserves unrelated links and directories, and is repeatable', () => {
  const dir = join(temp, 'custom');
  mkdirSync(join(dir, 'handoff'), { recursive: true });
  symlinkSync(temp, join(dir, 'grill-me'));
  for (let i = 0; i < 2; i++) {
    const result = link('--plugins', 'blue', dir);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /skip grill-me/);
    assert.equal(realpathSync(join(dir, 'grill-me')), temp);
    assert.equal(realpathSync(join(dir, 'handoff')), join(dir, 'handoff'));
    assert.deepEqual(readdirSync(dir).sort(), [...skills('blue'), ...skills('writing')].sort());
  }
});

it('rejects invalid selections before creating links', () => {
  for (const name of ['', ',', 'blue,unknown', '../blue']) {
    assert.equal(link('--plugins', name, join(temp, 'invalid')).status, 2);
  }
});

it('actually executes BLUE helpers through installed symlinks', () => {
  const dir = join(temp, 'helpers');
  assert.equal(link('--plugins', 'blue', dir).status, 0);
  const run = (path, ...args) => spawnSync(process.execPath, [join(dir, path), ...args], { encoding: 'utf8' });
  const task = join(temp, 'task');
  mkdirSync(task);
  writeFileSync(join(task, 'spec.md'), 'AC1');
  writeFileSync(join(task, 'tasks.json'), '{"tasks":[]}');
  const check = run('blue-factory/scripts/blue-check.mjs', 'tasks', task);
  assert.equal(check.status, 1, check.stderr);
  assert.match(check.stdout, /tasks.json/);
  const feedback = run('blue-babysit-pr/scripts/pr-feedback.mjs');
  assert.equal(feedback.status, 2);
  assert.match(feedback.stdout, /usage:/);
  assert.match(run('blue-factory/scripts/blue-contract.mjs').stdout, /ok:/);
  assert.equal(run('blue-factory/scripts/blue-review-usage.mjs', '--projects', task, '--json').stdout.trim(), '[]');
});
