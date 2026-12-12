---
name: blue-yolo
description: "Runs BLUE with reduced checks and opens a PR. Only for an explicit BLUE yolo request."
disable-model-invocation: true
user-invocable: false
---

# BLUE yolo

Only the user's explicit BLUE yolo request starts this mode. A request to work quickly or autonomously does not qualify.

Follow `../blue-factory/SKILL.md`, including Yolo runs and The whole lifecycle. Accept a ticket, description or task key and `--draft`, `--base` or `--fresh`. Record the request in `state.run` on resume or as soon as blue-start creates state. The request covers committing, pushing and opening this PR, subject to the factory's remaining gates.
