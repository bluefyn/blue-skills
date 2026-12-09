---
description: BLUE - babysit one open PR until GitHub lets it merge, and keep watching it. Resolves merge conflicts first, fixes red CI, handles engineers' comments before CodeRabbit's, checks each CodeRabbit suggestion before applying it, asks on GitHub when a comment stays unclear, replies to and resolves every thread, pushes the fixes, asks reviewers to look again, and wakes up for new comments, failures and conflicts
argument-hint: "[PR number or URL]"
disable-model-invocation: true
---

Babysit the PR: $ARGUMENTS

1. Read `${CLAUDE_PLUGIN_ROOT}/skills/blue-factory/SKILL.md` and follow it: config, task, state, entry gate.
2. Read `${CLAUDE_PLUGIN_ROOT}/skills/blue-babysit-pr/SKILL.md` and follow it.
3. Running this command is the request for every write blue-babysit-pr makes to this PR (blue-factory, Approvals).

The BLUE skills are hidden on purpose so that only `/blue` commands load them. Read them with the Read tool; the Skill tool can't load them.
