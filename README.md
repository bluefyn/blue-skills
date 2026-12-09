# agent-tools

Bluefyn's agent skills that don't belong to one code repository, shipped as a Claude Code plugin marketplace.

Skills that change with a repo's code stay in that repo (for example `flow-record-demo` and `verify-all` in `backend/.claude/skills/`). Skills here work on their own: compliance, security and other non-code work.

## Plugins

| Plugin | Skills | Use it for |
| --- | --- | --- |
| `compliance` | `compliance-answer`, `compliance-auditor-review` | auditor follow-ups, Oneleet controls and evidence, client security questionnaires |

## Install

Claude Code:

```bash
claude plugin marketplace add bluefyn/agent-tools
claude plugin install compliance@bluefyn-agent-tools
```

From a local checkout, pass the folder instead: `claude plugin marketplace add ~/Work/agent-tools`. Inside a session, `/plugin` does the same.

Plugin skills are namespaced: `compliance:compliance-answer`. If you had a copy in `~/.claude/skills/`, delete it after installing, or both load.

Codex and Cursor read `~/.agents/skills/`. Link the skills there:

```bash
scripts/link-skills.sh
```

## Layout

```
.claude-plugin/marketplace.json      lists the plugins
plugins/<plugin>/.claude-plugin/plugin.json
plugins/<plugin>/skills/<skill>/SKILL.md
scripts/link-skills.sh               links skills for Codex and Cursor
```

## Adding a skill

1. Put it in `plugins/<plugin>/skills/<name>/SKILL.md`, or create a new plugin folder and list it in `marketplace.json`.
2. Refer to files inside the skill by relative path (`references/x.md`), and to a sibling skill as `../<name>/`. Never use `~/.claude/skills/...`: the plugin installs elsewhere.
3. Bump `version` in the plugin's `plugin.json` and in `marketplace.json`. Clients update only when the version changes.
4. Run `claude plugin validate .` before you open the PR.

## What may go in

This repo holds the skills' eval fixtures, which include audit records. Keep it private. Never commit secret values, customer data or personal data. Records list setting names, never values.
