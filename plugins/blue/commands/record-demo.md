---
description: BLUE - record a demo video of a feature, page or flow in the house style. Drives the real screens with a script and renders a 1080p MP4 with a title sting, cards, captions, zooms and sound, plus a poster. Local only; it never posts the video
argument-hint: "<feature, page or flow to show> [PR number, ticket or branch]"
disable-model-invocation: true
---

Record a demo video of: $ARGUMENTS

1. Read `${CLAUDE_PLUGIN_ROOT}/skills/blue-record-demo/SKILL.md` and follow it.
2. This command works in gitignored folders (`apps/web/tmp/demo-video/` and `tmp/demo-videos/`) and changes no BLUE state. Skip blue-factory's "Every command starts here" steps.
3. It doesn't commit, push or post. Share the video only when the user asks.

The BLUE skills are hidden on purpose so that only `/blue` commands load them. Read them with the Read tool; the Skill tool can't load them.
