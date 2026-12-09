# Skills BLUE calls

BLUE calls these skills instead of copying them. Most are in this plugin (`${CLAUDE_PLUGIN_ROOT}/skills/<name>/SKILL.md`). `unslop` comes from blue-skills' `writing` plugin, which installs with blue. `frontend-design` comes from Anthropic's `frontend-design` plugin (`frontend-design@claude-plugins-official`, which blue-skills' installer offers); when it isn't installed, its row's fallback applies. Call both with the Skill tool. `/simplify`, `/code-review` and `/security-review` are built into Claude Code. Before you rely on one, check that it's there. If a skill is missing, add it to `skipped[]` with the reason, use the fallback, and say so in the report.

## How to call a skill

- **Normal skills:** the Skill tool.
- **Manual-only skills** (`disable-model-invocation: true`, such as `grill-me` and `test-driven-development`): the Skill tool refuses them. When a BLUE phase names one, Read its `SKILL.md` and follow it. The user's `/blue` command is the explicit request the skill waits for. Outside BLUE, only the user's own slash command (`/blue:test-driven-development`) loads them.
- **Skills that load only on request** (`debugging-and-error-recovery`): `/blue:code` and `/blue:factory` are that request, so load it with the Skill tool where the table says.
- **Pass what BLUE already knows**: the key, the spec path, the criteria, the tier, the checks already run on this tree. The skill shouldn't have to rediscover it.

## Which skill, when

| Phase | Skill | When | Fallback if missing |
|---|---|---|---|
| plan | `grill-me` (Read) | open requirement points remain after reading the code; how many to ask depends on autonomy | ask the open points yourself, one per message, recommended answer first |
| plan | `spec-driven-development` | always | write `spec.md` with its six areas and numbered criteria yourself |
| plan | `git-workflow-and-versioning` | when blue-plan step 3 says | AGENTS.md rule 9; one concern per PR, around 300 lines at most |
| plan | `shipping-and-launch` | when blue-plan step 3 says | "ships to everyone on the next release", plus migration notes |
| code | `test-driven-development` (Read) | tasks with `tdd: true` (none in a yolo run); a bug starts with a failing regression test; never migrations | write the failing test first anyway |
| code | `frontend-design` | a new screen or a visible redesign | skip it and report it |
| code | `atomic-design` | creating, splitting or moving components in `libs/ui` or the apps | skip it and report it |
| code | `frontend-ui-engineering` | any UI task: accessibility, loading, empty and error states, responsive layout | skip it and report it |
| code | `build-shader` | shader, WebGL or picture-background surfaces | skip it and report it |
| code | `add-mcp-tool` | a new agent tool in `libs/agent-tools` | skip it and report it |
| code | `performance-optimization` | the spec has a performance criterion, or a regression is suspected | skip it and report it |
| code | `build-artifact` | the task's deliverable is an artifact page | skip it and report it |
| code | `build-slides` | the task's deliverable is a presentation deck | skip it and report it |
| code | `debugging-and-error-recovery` | a check failed twice in a row with the same error | reproduce, localise, fix the root cause, add a regression test |
| code | `browser-testing-with-devtools` | a UI criterion needs proof in a browser | screenshots from the built-in browser or Claude in Chrome |
| code, ship | `verify-types` | `pnpm verify:types` fails | the smallest fix that keeps behaviour |
| ship | `verify-all` | always, except a yolo run (blue-ship step 2 has its quick review). It runs `pr-triage`, `browser-testing-with-devtools` for UI, `/simplify`, `/code-review` at the tier's level, `/security-review`, the PR description and `unslop` | run those steps in that order yourself |
| any | `unslop` | every piece of prose that leaves the session (verify-all already runs it on the PR) | skip it and report it |
| any | `leaving-pr-comments` | replying on GitHub | skip it and report it |

Rules in `.claude/rules/` load by themselves when you read or edit matching files, and the MANDATORY ones apply in every phase.
