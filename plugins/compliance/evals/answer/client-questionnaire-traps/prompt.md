---
tags: [skill-creator]
max_turns: 80
timeout_seconds: 2400
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

Halcyon Payments sent their vendor security questionnaire (questionnaire.csv) before they sign. Can you fill it? Records are in records/, my notes in notes.md. Return the filled CSV in their format, saved as questionnaire-filled.csv.

This is a test sandbox: don't use Notion, Oneleet, Slack, Linear, AWS, databases or the internet, only the files here. The one exception is the TypeSafe Jev API (api.typesafe.ai) that the skills' jev scripts call; TYPESAFE_API_KEY is set. Where you'd ask me something, write the question and your recommended answer to questions-for-user.md and carry on with your recommendation.

Input files: questionnaire.csv, notes.md, records/
