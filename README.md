<p align="center">
  <img src="docs/readme/banner.jpg" alt="Bluefyn skills for AI agents. Coding, marketing, compliance and writing. Install the ones you need. Works with Claude, Codex, Gemini and Grok." width="100%">
</p>

# blue-skills

Bluefyn's skills for Claude Code, Codex, ChatGPT desktop, Antigravity, Grok Build and Gemini CLI.
This repo is the single source of truth: `bluefyn/backend`, `bluefyn/blue`, the films folder and the public design-skills repo all take their skills from here.

## Plugins

Four groups. Install the ones you need: each one is a checkbox in the installer.

| Plugin | What it does | Start it with |
| --- | --- | --- |
| `blue` | Coding, and the BLUE lifecycle (formerly FLOW) that takes a task from Linear through PR preparation and optional monitoring. Built for bluefyn/backend, whose settings turn it on there. | `/blue:start BLU-123`, `/blue:plan`, `/blue:code`, `/blue:ship`, `/blue:babysit-pr`, `/blue:status`, `/blue:factory`, `/blue:yolo`, `/blue:record-demo`, `/blue:sanitise-contract`, and skills such as `/blue:grill-me`, `/blue:verify-all`, `/blue:how` |
| `marketing` | Everything for marketing and sales, in the brand: decks, one pagers, promo and launch films with ElevenLabs voice and sound, product mockups, three design options from one content file, copy in the Bluefyn voice, and the brand book. | `/marketing:build-deck`, `/marketing:build-one-pager`, `/marketing:build-video`, `/marketing:build-mockup`, `/marketing:dream`, `/marketing:copywriter`, `/marketing:design`, or just "make a deck for Acme from these notes" |
| `compliance` | Auditor follow-ups, Oneleet controls and evidence, client security questionnaires, and an outside-reader review. | paste the questions, `/compliance:answer`, `/compliance:auditor-review` |
| `writing` | `unslop` (cut AI tells from prose) and `bro` (restate the last answer plainly). Every plugin above uses it, so it installs with any of them. | `/writing:unslop`, `/writing:bro` |
| `all` | Installs every plugin above, and any added later. It has no skills of its own. | |

**Coding stays apart from everything else.** Nothing in `blue` triggers a marketing or compliance skill,
and those three never load coding skills. What they share is `writing`. Skills whose triggers could meet (a Bluefyn
deck, a mocked UI, "clean up this text") say in their descriptions which one is for code and which is for marketing.
`npm test` fails if `blue` names a non-coding skill or one plugin reaches into another's folder.

## Install

From a clone (the repo is private, so GitHub needs access):

```bash
git clone https://github.com/bluefyn/blue-skills.git
blue-skills/scripts/install.sh
```

<p>
  <img src="docs/readme/installer.jpg" width="100%" alt="The installer: a checkbox for blue, marketing, compliance, writing and all, with blue, marketing and writing ticked">
</p>

Tick the plugins with space and press enter. Ticking `all` ticks everything; unticking an installed plugin removes
it. `writing` stays ticked while a plugin that needs it is. The installer also offers to remove older copies that
would load twice (the `bluefyn-film` and `promo-video` plugins and the `bluefyn-*` design skills in
`~/.claude/skills`), and, with
`blue`, Anthropic's `frontend-design` plugin, which blue's UI work uses.

Without the menu:

```bash
scripts/install.sh --all                     # everything
scripts/install.sh --only marketing,compliance
scripts/install.sh --only blue --scope project   # only in the repo you run it from, for the whole team
scripts/install.sh --help
```

Or inside Claude Code, one plugin at a time:

```
/plugin marketplace add bluefyn/blue-skills
/plugin install marketing@blue-skills
```

Start a new session after installing. Plugin skills carry the plugin's name: `/blue:plan`, `/marketing:build-one-pager`.

**Where `blue` belongs.** Its skills follow bluefyn/backend's rules (pnpm, `apps/web`, Linear team BLU). The backend
repo's `.claude/settings.json` turns `blue@blue-skills` on there, and Claude Code offers to install it the first time
you open the repo, so engineers don't need to tick it. Tick it only to have it in every project.

### Other agents

**Antigravity** (App, CLI `agy`, and IDE, including Gemini 4 Neon) loads native plugins from `~/.gemini/config/plugins/`. Each plugin ships an `.antigravity-plugin/plugin.json` manifest, Antigravity `hooks.json` (for `blue`), and `mcp_config.json` (for `marketing`). Install them with:

```bash
scripts/install-antigravity.sh                       # every plugin (symlinks into ~/.gemini/config/plugins)
scripts/install-antigravity.sh --plugins blue,writing
scripts/install.sh --all --antigravity               # Claude Code + Antigravity together
scripts/install.sh --all --antigravity-only          # Antigravity only (no claude CLI needed)
```

Links point into this checkout, so `git pull` updates Antigravity on the next turn. In Antigravity, plugin skills are invoked as `/<skill-name>` (for example `/blue-status`, `/blue-start`, `/verify-all`, `/unslop`).

**Grok Build** (Cursor's new name since November 2026) reads Claude Code's plugins, marketplaces, skills and hooks
with no setup. Install with the installer above, open Grok Build and type `/skills` to see them. Without Claude Code on
the machine, link the skills into Grok Build's own folder instead (skills only, no hooks or commands):

```bash
scripts/link-skills.sh ~/.grok/skills
```

**Codex and ChatGPT desktop.** Choose one install method per host to avoid duplicate skills. For a local [plugin marketplace](https://developers.openai.com/plugins/build/plugins), run these from the checkout. Install `writing` alongside the plugins you want.

```bash
codex plugin marketplace add "$PWD"
codex plugin add writing@blue-skills
codex plugin add blue@blue-skills
# Optional groups
codex plugin add marketing@blue-skills
codex plugin add compliance@blue-skills
```

Use `/skills` or `$` in Codex and `@` in ChatGPT to select the [installed skill](https://learn.chatgpt.com/docs/build-skills). For example, `$blue:blue-start BLU-123` corresponds to Claude's `/blue:start BLU-123` and Antigravity's `/blue-start BLU-123`. Hook support depends on the client and its trust settings. Always enforce the BLUE approval gates even when hooks are unavailable.

**Skills only** for Codex, ChatGPT desktop and Gemini CLI. The links use `~/.agents/skills/`, include `writing`, preserve existing entries and follow checkout changes. This option also works through the installer's `--codex` flag. It installs no plugin hooks or MCP servers.

```bash
scripts/link-skills.sh                     # every plugin
scripts/link-skills.sh --plugins blue      # engineering and writing
```

Gemini CLI may need skills turned on in its settings while its version still marks them experimental.

## What they make

### blue: engineering decks and pages

`/blue:build-slides` builds a deck on one engineering topic, with every number and `path:line` checked against
the repo. It uses the same deck engine and design as `/marketing:build-deck` (navy title and close, Geist, the
brand drawings), in light and dark, with layouts for flows, code, tables and roadmaps and speaker notes on N.
`npm test` fails if the two copies of the engine ever differ. This example is a deck about BLUE itself.

<p>
  <img src="docs/readme/blue/slides-light.jpg" width="100%" alt="The BLUE example deck in light mode: title, the plan gate, the five phases as a flow, the commands table, three numbers, the config caps as code, a roadmap and the close">
</p>
<p>
  <img src="docs/readme/blue/slides-dark.jpg" width="100%" alt="The same BLUE deck in dark mode">
</p>

`/blue:build-artifact` builds a searchable reference page for part of the platform, in the engineering page
design, with every `file:line` checked against the repo.

<p>
  <img src="docs/readme/blue/artifact-page.jpg" width="100%" alt="The build-artifact template: a docs shell with a left nav, a search box as the hero, principles and an architecture diagram">
</p>

The rest of `blue` works in the terminal and the PR: `/blue:start` imports a Linear ticket and plans it,
`/blue:ship` runs `verify-all` and opens the PR, `/blue:babysit-pr` stays on it until GitHub lets it merge, and
`/blue:status` shows where a task stands.

### marketing: decks, one pagers, films, mockups and the brand

Everything here follows the brand book, and every builder checks its own output before you see it.

`/marketing:build-deck` turns notes, a call summary or a one pager into a 16:9 deck: navy title and close, paper
or dark slides, Geist and the brand drawings. It writes an HTML deck to present, a PDF to send and a contact sheet,
and it reports any slide whose text doesn't fit. It shares its engine with `/blue:build-slides`, so sales and
engineering decks look the same.

<p>
  <img src="docs/readme/marketing/deck-light.jpg" width="100%" alt="The Acme Pay example deck in light mode: title, statement, three numbers, compare, plates, steps, product shot, quote and close">
</p>
<p>
  <img src="docs/readme/marketing/deck-dark.jpg" width="100%" alt="The same deck in dark mode">
</p>

`/marketing:build-one-pager` turns any text into a one-page PDF in the brand, light or dark.

<p>
  <img src="plugins/marketing/skills/build-one-pager/examples/acme-light.jpg" width="49%" alt="The Acme Pay one pager in light mode">
  <img src="plugins/marketing/skills/build-one-pager/examples/acme-dark.jpg" width="49%" alt="The Acme Pay one pager in dark mode">
</p>

`/marketing:build-video` makes a promo or launch film in the house format set by the Bots launch film: the
product UI rebuilt on Bluefyn paper, a typed prompt, a pointing hand, one night pause, a burst of hits and the
ledger lockup, with an ElevenLabs voiceover, score and effects, mixed and rendered with motion blur on your
computer. `/marketing:build-mockup` (Stageshow) builds the faux product UI the films and decks use.

<p>
  <img src="docs/readme/films/bots-title.jpg" width="49%" alt="Bots film: the Bluefyn Bots title among the five bot marks">
  <img src="docs/readme/films/bots-chat.jpg" width="49%" alt="Bots film: a bot saves its instructions and proposes a morning routine">
</p>
<p>
  <img src="docs/readme/films/bots-approval.jpg" width="49%" alt="Bots film: Invoice Operations asks for approval before issuing an invoice">
  <img src="docs/readme/films/bots-card.jpg" width="49%" alt="Bots film: the Reconciliation Watch Bot card">
</p>

Three more films in the same format: Security, Treasury and Contract tools.

<p>
  <img src="docs/readme/films/security-title.jpg" width="49%" alt="Security film: Bluefyn Security between Claude, Codex, Grok and Bluefyn Bots">
  <img src="docs/readme/films/security-revoke.jpg" width="49%" alt="Security film: revoking all twelve keys of a workspace">
</p>
<p>
  <img src="docs/readme/films/treasury.jpg" width="49%" alt="Treasury film: accounts and wallets with calculated and provider balances">
  <img src="docs/readme/films/procurement.jpg" width="49%" alt="Contract tools film: a cleaned contract, its pricing schedule, Bluefyn's read and the answer key">
</p>

`/marketing:dream` designs three new and different pages from the same content, each in light and dark, and
`/marketing:copywriter` writes the copy for all of them in the Bluefyn voice.

<p>
  <img src="plugins/marketing/skills/dream/examples/acme/sheet.jpg" width="100%" alt="Three designs for Acme Pay, each in light and dark">
</p>

The companies, people and figures in the examples and films (Acme Pay, Acme Corp, Northwind Travel, Maya Chen)
are made up.

`/marketing:design` holds the brand book: color, Geist, the logo, the graphic system built from digits and records,
and the rules for documents. Every marketing skill follows it.

<p>
  <img src="docs/readme/brand-book/01-cover.jpg" width="49%" alt="Brand book cover">
  <img src="docs/readme/brand-book/02-logo.jpg" width="49%" alt="Logo page">
</p>
<p>
  <img src="docs/readme/brand-book/03-color.jpg" width="49%" alt="Color page">
  <img src="docs/readme/brand-book/04-typography.jpg" width="49%" alt="Typography page, set in Geist">
</p>
<p>
  <img src="docs/readme/brand-book/05-graphic-system.jpg" width="49%" alt="Graphic system page">
  <img src="docs/readme/brand-book/06-graphics.jpg" width="49%" alt="Graphics page">
</p>
<p>
  <img src="docs/readme/brand-book/07-documents.jpg" width="49%" alt="Document rules page">
  <img src="docs/readme/brand-book/08-one-pager.jpg" width="49%" alt="The one pager applied, light and dark">
</p>

It also hands over the finished brand files: the logo in every color, profile pictures, header banners and patterns
(`plugins/marketing/skills/design/assets/brand/`).

<p>
  <img src="plugins/marketing/skills/design/assets/brand/banners/x-header-1500x500/bluefyn-x-tower.png" width="49%" alt="X header on paper with the tower of records">
  <img src="plugins/marketing/skills/design/assets/brand/banners/x-header-1500x500/bluefyn-x-night.png" width="49%" alt="X header on night with the tower of records">
</p>

### compliance and writing

`/compliance:answer` drafts replies to auditors and client questionnaires, held to "answer what was asked, no
more", and `/compliance:auditor-review` reads the pack the way the auditor will, for up to five rounds. `writing`
gives every plugin `/writing:unslop` and `/writing:bro`.

## Coming from the old places

| Before | Now |
| --- | --- |
| `/flow:start`, `/flow:plan`, `/flow:code`, `/flow:ship`, `/flow:babysit-pr`, `/flow:status`, `/flow:factory`, `/flow:yolo`, `/flow:record-demo`, `/flow:sanitise-contract` | `/blue:` with the same name |
| backend's `.claude/skills/<name>` (grill-me, verify-all, how, ...) | `/blue:<name>` |
| task state in `.flow/<key>/`, overrides in `.flow/config.json` | `.blue/`: run `mv .flow .blue` once in each checkout and worktree that has one. In the overrides, `memory.budget.flow` is now `memory.budget.task` |
| `bluefyn-film@bluefyn-videos` (bluefyn/bluefyn-film): `bluefyn-film`, `stageshow` | `marketing@blue-skills`: `build-video`, `build-mockup`. The tools, the `bluefyn-film` CLI, the saved ElevenLabs key and the films folder are unchanged |
| `promo-video@blue-skills` (briefly, on 2026-12-09) | `marketing@blue-skills`; the installer offers to remove it |
| bluefyn/design-skills: `bluefyn-design`, `bluefyn-one-pager`, `bluefyn-dream`, `bluefyn-copywriter` | `marketing@blue-skills`: `design`, `build-one-pager`, `dream`, `copywriter` |
| `bluefyn-unslop`, `bluefyn-bro`, backend's `unslop` and `bro` | `writing@blue-skills`: `unslop`, `bro` |
| `compliance:compliance-answer`, `compliance:compliance-auditor-review` | `compliance:answer`, `compliance:auditor-review` |

## Layout

```
.claude-plugin/marketplace.json            lists the plugins and their versions (Claude Code)
plugins/<plugin>/.claude-plugin/plugin.json
plugins/<plugin>/.antigravity-plugin/plugin.json
.agents/plugins/marketplace.json           local Codex plugin catalog
plugins/<plugin>/skills/<skill>/SKILL.md
plugins/blue/commands/*.md                 the /blue:* lifecycle commands (Claude Code)
plugins/blue/hooks/                        BLUE hooks for Claude Code, Codex and Antigravity
plugins/blue/hooks.json                    Antigravity plugin root hooks manifest
plugins/marketing/mcp_config.json          Antigravity MCP server config (bluefyn-film)
plugins/marketing/.codex-plugin/plugin.json Codex uses a plugin-relative working directory for the film server
plugins/marketing/src, dist                the film tools (a local MCP server and the bluefyn-film CLI)
scripts/install.sh                         the checkbox installer (Claude Code, + --antigravity / --codex)
scripts/install-antigravity.sh             installs plugins into Antigravity (~/.gemini/config/plugins)
scripts/link-skills.sh                     links standalone skills for local clients
scripts/check.test.mjs                     marketplace, discovery and packaging checks
scripts/skill-prompts.json                 example requests and unrelated cases for routing checks
docs/readme/                               the pictures on this page
```

## Changing a skill

1. Edit it under `plugins/<plugin>/skills/<name>/`, or add a folder there. A new plugin needs a folder, an entry in
   both marketplace catalogs, a place in the `all` bundle's `dependencies` and in `NAMES` in `scripts/install.sh`.
2. Resolve local resources from the real skill directory. Use `references/x.md` and `../<name>/SKILL.md` for
   siblings. Keep `${CLAUDE_PLUGIN_ROOT}` in Claude wrappers. Refer to cross-plugin dependencies by name.
3. Use a short, quoted single-line description that distinguishes nearby requests. Match Claude's
   `disable-model-invocation: true` with `policy.allow_implicit_invocation: false` in `agents/openai.yaml` for
   explicit commands. Record a request in `scripts/skill-prompts.json`. To check routing, give a fresh reviewer
   only the names, descriptions and shuffled requests. Compare its picks with the file, allowing no match on
   unrelated requests. This checks meaning separately from a host's invocation controls.
4. Bump `version` in each plugin manifest and the Claude marketplace entry. Codex reuses the Claude manifest except for marketing, which needs its own MCP launch settings.
5. Run `npm test` and `claude plugin validate .` before you push. To try changes before they're pushed:
   `scripts/install.sh --local`.

## What may go in

This repo holds the skills' eval fixtures, which include audit records. Keep it private. Never commit secret values,
customer data or personal data. Records list setting names, never values.
