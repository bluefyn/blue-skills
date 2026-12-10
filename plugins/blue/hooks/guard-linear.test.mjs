import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, describe, it } from 'node:test';

import { configuredProject, decideIssue, isProject } from './guard-linear.mjs';

const script = fileURLToPath(new URL('./guard-linear.mjs', import.meta.url));
const settings = JSON.parse(readFileSync(new URL('./hooks.json', import.meta.url), 'utf8'));
const agyHooks = JSON.parse(readFileSync(new URL('../hooks.json', import.meta.url), 'utf8'));
const scratch = mkdtempSync(join(tmpdir(), 'guard-linear-'));

after(() => rmSync(scratch, { recursive: true, force: true }));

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

  it('supports Antigravity call_mcp_tool and direct save_issue payloads and root hooks.json', () => {
    const deny = run(
      JSON.stringify({
        hookEventName: 'PreToolUse',
        toolCall: {
          id: 't1',
          name: 'call_mcp_tool',
          args: { ServerName: 'linear_linear', ToolName: 'save_issue', Arguments: { team: 'BLU', title: 'x' } },
        },
      }),
    );
    assert.equal(deny.status, 0);
    assert.equal(JSON.parse(deny.stdout).decision, 'deny');

    const allow = run(
      JSON.stringify({
        hookEventName: 'PreToolUse',
        toolCall: {
          id: 't2',
          name: 'call_mcp_tool',
          args: { ServerName: 'linear_linear', ToolName: 'save_issue', Arguments: { team: 'BLU', assignee: 'me' } },
        },
      }),
    );
    assert.deepEqual(JSON.parse(allow.stdout), { decision: 'allow' });

    const otherTool = run(
      JSON.stringify({
        hookEventName: 'PreToolUse',
        toolCall: {
          id: 't3',
          name: 'call_mcp_tool',
          args: { ServerName: 'linear_linear', ToolName: 'list_issues', Arguments: {} },
        },
      }),
    );
    assert.deepEqual(JSON.parse(otherTool.stdout), { decision: 'allow' });

    const directDeny = run(
      JSON.stringify({
        hookEventName: 'PreToolUse',
        toolCall: { id: 't4', name: 'linear_save_issue', args: { team: 'BLU', title: 'x' } },
      }),
    );
    assert.equal(JSON.parse(directDeny.stdout).decision, 'deny');

    const eagerDeny = run(
      JSON.stringify({
        hookEventName: 'PreToolUse',
        toolCall: { id: 't4b', name: 'mcp_linear_save_issue', args: { team: 'BLU', title: 'x' } },
      }),
    );
    assert.equal(JSON.parse(eagerDeny.stdout).decision, 'deny');

    const agyEntry = agyHooks['blue-guard-linear'].PreToolUse[0];
    assert.ok(new RegExp(`^(?:${agyEntry.matcher})$`).test('call_mcp_tool'));
    assert.ok(new RegExp(`^(?:${agyEntry.matcher})$`).test('linear_save_issue'));
    assert.ok(new RegExp(`^(?:${agyEntry.matcher})$`).test('mcp_linear_save_issue'));
  });

  it('enforces taskSource.project when a repo commits .blue.json', () => {
    const repoDir = join(scratch, 'repo-with-project');
    mkdirSync(join(repoDir, '.git'), { recursive: true });
    writeFileSync(
      join(repoDir, '.blue.json'),
      JSON.stringify({
        taskSource: {
          type: 'linear',
          team: 'BLU',
          project: 'Proactive agents (eng)',
          projectSlug: 'proactive-agents-eng-87a61d466b7b',
          projectSlugId: '87a61d466b7b',
        },
      }),
    );

    const proj = configuredProject(repoDir);
    assert.equal(proj.name, 'Proactive agents (eng)');
    assert.equal(isProject('proactive agents (ENG)', proj), true);
    assert.equal(isProject('87a61d466b7b', proj), true);
    assert.equal(isProject('https://linear.app/bluefyn/project/proactive-agents-eng-87a61d466b7b/overview', proj), true);
    assert.equal(isProject('Billing', proj), false);

    const missing = run(
      JSON.stringify({
        cwd: repoDir,
        tool_name: 'mcp__linear__save_issue',
        tool_input: { team: 'BLU', title: 'x', assignee: 'me' },
      }),
    );
    assert.equal(JSON.parse(missing.stdout).hookSpecificOutput.permissionDecision, 'deny');
    assert.match(JSON.parse(missing.stdout).hookSpecificOutput.permissionDecisionReason, /Proactive agents \(eng\)/);

    const wrong = run(
      JSON.stringify({
        hookEventName: 'PreToolUse',
        cwd: '',
        workspacePaths: [repoDir],
        toolCall: {
          id: 't5',
          name: 'call_mcp_tool',
          args: {
            ServerName: 'linear_linear',
            ToolName: 'save_issue',
            Arguments: { team: 'BLU', title: 'x', assignee: 'me', project: 'Billing' },
          },
        },
      }),
    );
    assert.equal(JSON.parse(wrong.stdout).decision, 'force_ask');

    const ok = run(
      JSON.stringify({
        hookEventName: 'PreToolUse',
        workspacePaths: [repoDir],
        toolCall: {
          id: 't6',
          name: 'call_mcp_tool',
          args: {
            ServerName: 'linear_linear',
            ToolName: 'save_issue',
            Arguments: { team: 'BLU', title: 'x', assignee: 'me', project: 'Proactive agents (eng)' },
          },
        },
      }),
    );
    assert.deepEqual(JSON.parse(ok.stdout), { decision: 'allow' });
  });
});
