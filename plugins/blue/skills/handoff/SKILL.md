---
name: handoff
description: "Writes a compact session handoff for another agent to resume the current work."
argument-hint: "What will the next session be used for?"
disable-model-invocation: true
---

Write a handoff for the next session's stated focus. Include the goal, constraints, decisions, branch and working directory, changed files, checks and results, blockers and next action. Name a relevant skill only if it helps resume.

Link existing specs, issues, commits or diffs instead of duplicating them. Redact secrets and personal data. Save a unique file in the OS temporary directory outside the workspace and return its path. Without file access, provide the handoff inline.
