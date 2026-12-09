import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import { decideIssue } from './guard-linear.mjs';

const script = fileURLToPath(new URL('./guard-linear.mjs', import.meta.url));
const settings = JSON.parse(readFileSync(new URL('./hooks.json', import.meta.url), 'utf8'));

const create = (input, tool = 'mcp__linear__save_issue') => decideIssue({ tool_name: tool, tool_input: { team: 'BLU', title: 'ar: x', ...input } });

describe('decideIssue', () => {
  it('denies a new issue that names no assignee, and says what to pass', () => {
    const decision = create({});

    assert.equal(decision.decision, 'deny');
    assert.match(decision.reason, /assignee: "me"/);
  });

  it('lets a new issue through when it has an owner', () => {
    assert.equal(create({ assignee: 'me' }), null);
    assert.equal(create({ assignee: 'Karen' }), null);
  });

  it('asks the user before a new issue that is left unassigned on purpose', () => {
    assert.equal(create({ assignee: null }).decision, 'ask');
    assert.equal(create({ assignee: '  ' }).decision, 'ask');
  });

  it('leaves updates alone, whatever they change', () => {
    assert.equal(create({ id: 'BLU-123', state: 'In Progress' }), null);
    assert.equal(create({ id: 'BLU-123', assignee: null }), null);
  });

  it('covers the Linear server under any name, and no other tool', () => {
    assert.equal(create({}, 'mcp__claude_ai_Linear__save_issue').decision, 'deny');
    assert.equal(create({}, 'mcp__linear__save_comment'), null);
    assert.equal(create({}, 'Bash'), null);
    assert.equal(decideIssue({ tool_name: 'mcp__linear__save_issue' }), null);
    assert.equal(decideIssue(), null);
  });
});

describe('the hook', () => {
  const run = (input) => spawnSync(process.execPath, [script], { input, encoding: 'utf8' });

  it('prints a deny decision for a create without an assignee', () => {
    const out = run(JSON.stringify({ tool_name: 'mcp__linear__save_issue', tool_input: { team: 'BLU', title: 'ar: x' } }));

    assert.equal(out.status, 0);
    assert.equal(JSON.parse(out.stdout).hookSpecificOutput.permissionDecision, 'deny');
  });

  it('prints nothing for a create with an owner, and fails open on input it cannot read', () => {
    assert.equal(run(JSON.stringify({ tool_name: 'mcp__linear__save_issue', tool_input: { team: 'BLU', assignee: 'me' } })).stdout, '');

    const broken = run('not json');

    assert.equal(broken.status, 0);
    assert.equal(broken.stdout, '');
  });

  it('is registered in hooks.json for every save_issue tool', () => {
    const entry = settings.hooks.PreToolUse.find((each) => each.hooks.some((hook) => hook.command.includes('guard-linear.mjs')));

    assert.ok(entry, 'guard-linear.mjs is not registered');
    assert.ok(new RegExp(`^(?:${entry.matcher})$`).test('mcp__linear__save_issue'));
    assert.ok(!new RegExp(`^(?:${entry.matcher})$`).test('mcp__linear__get_issue'));
  });
});
