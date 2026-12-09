---
description: BLUE - anonymise a contract (PDF, Word .docx, Markdown or TXT, one file or a folder) with the contract sanitiser. Proposes the three presets (PII only; PII and client; PII, client and fees), PII only first, with Claude Code reading the contract under the subscription, or lets you mask, fake or keep each field group, and links the output folder
argument-hint: "[path to a contract or a folder of contracts]"
disable-model-invocation: true
---

Sanitise: $ARGUMENTS

1. Read `${CLAUDE_PLUGIN_ROOT}/skills/blue-sanitise-contract/SKILL.md` and follow it. With no argument above, its step 1 asks for the file or folder.
2. This command changes no BLUE state. Skip blue-factory's "Every command starts here" steps.
3. It doesn't commit, push or share the output. Commit a sanitised file only when the user asks.

The BLUE skills are hidden on purpose so that only `/blue` commands load them. Read them with the Read tool; the Skill tool can't load them.
