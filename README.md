<p align="center">
  <img src="docs/readme/banner.jpg" alt="Bluefyn skills for Claude Code. Coding, promo films, marketing and compliance. Install the ones you need." width="100%">
</p>

# blue-skills

Bluefyn's agent skills, as a Claude Code plugin marketplace. This repo is where they live: the backend repo, the
films folder and the public design-skills repo now take their skills from here.

## Plugins

Install the ones you need. Each one is a checkbox in the installer.

| Plugin | What it does | Start it with |
| --- | --- | --- |
| `blue` | Coding, and the BLUE lifecycle (formerly FLOW) that takes a task from Linear to a merged PR. Built for bluefyn/backend, whose settings turn it on there. | `/blue:start BLU-123`, `/blue:plan`, `/blue:code`, `/blue:ship`, `/blue:babysit-pr`, `/blue:status`, `/blue:factory`, `/blue:yolo`, `/blue:record-demo`, `/blue:sanitise-contract`, and skills such as `/blue:grill-me`, `/blue:verify-all`, `/blue:how` |
| `promo-video` | Promo, product and launch films in the Bots-launch format, with ElevenLabs voice, score and sound, rendered on your computer. | "make a Bluefyn video for <feature>", `/promo-video:film`, `/promo-video:stageshow` |
| `marketing` | The brand book and design method, one pagers from any text, three design options from one content file, and a copywriter. | "make a one pager for Acme from these notes", `/marketing:one-pager`, `/marketing:design`, `/marketing:dream`, `/marketing:copywriter` |
| `compliance` | Auditor follow-ups, Oneleet controls and evidence, client security questionnaires, and an outside-reader review. | paste the questions, `/compliance:answer`, `/compliance:auditor-review` |
| `writing` | `unslop` (cut AI tells from prose) and `bro` (restate the last answer plainly). Every plugin above uses it, so it installs with any of them. | `/writing:unslop`, `/writing:bro` |
| `all` | Installs every plugin above, and any added later. It has no skills of its own. | |

**Coding stays apart from everything else.** Nothing in `blue` triggers a promo-video, marketing or compliance skill,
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
  <img src="docs/readme/installer.jpg" width="100%" alt="The installer: a checkbox per plugin, with blue, marketing and writing ticked">
</p>

Tick the plugins with space and press enter. Ticking `all` ticks everything; unticking an installed plugin removes
it. `writing` stays ticked while a plugin that needs it is. The installer also offers to remove older copies that
would load twice (the `bluefyn-film` plugin and the `bluefyn-*` design skills in `~/.claude/skills`), and, with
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

Start a new session after installing. Plugin skills carry the plugin's name: `/blue:plan`, `/marketing:one-pager`.

**Where `blue` belongs.** Its skills follow bluefyn/backend's rules (pnpm, `apps/web`, Linear team BLU). The backend
repo's `.claude/settings.json` turns `blue@blue-skills` on there, and Claude Code offers to install it the first time
you open the repo, so engineers don't need to tick it. Tick it only to have it in every project.

**Codex and Cursor** read `~/.agents/skills/`. Link the skills there (add `--codex` to the installer, or run this):

```bash
scripts/link-skills.sh                     # every plugin
scripts/link-skills.sh --plugins blue,writing
```

## What they make

### blue: engineering pages and decks

`/blue:build-artifact` builds a searchable reference page for part of the platform, and `/blue:build-slides` a deck,
both in the engineering design system: Geist, a dark and a light theme, the Bluefyn mark, and every number and
`file:line` checked against the repo before it ships. These are the two templates as they ship, before any content.

<p>
  <img src="docs/readme/blue/artifact-page.jpg" width="100%" alt="The build-artifact template: a docs shell with a left nav, a search box as the hero, principles and an architecture diagram">
</p>

<p>
  <img src="docs/readme/blue/deck-title.jpg" width="49%" alt="The build-slides title slide: the Bluefyn symbol and a three-line title on a dark ground">
  <img src="docs/readme/blue/deck-slides.jpg" width="49%" alt="Four build-slides layouts: three numbers, a request path diagram, a sequence diagram and a four-phase roadmap">
</p>

The rest of `blue` works in the terminal and the PR: `/blue:start` imports a Linear ticket and plans it,
`/blue:ship` runs `verify-all` and opens the PR, `/blue:babysit-pr` stays on it until GitHub lets it merge, and
`/blue:status` shows where a task stands.

### promo-video: launch films

`/promo-video:film` makes a film in the house format set by the Bots launch film: the product UI rebuilt on
Bluefyn paper, a typed prompt, a pointing hand, one night pause, a burst of hits and the ledger lockup, with an
ElevenLabs voiceover, score and effects, mixed and rendered with motion blur on your computer.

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

The companies and people in the films (Acme Corp, Northwind Travel, Maya Chen) are made up.

### marketing: one pagers, design options and the brand book

`/marketing:one-pager` turns notes, an email or a call summary into a one-page PDF in the brand, light or dark.

<p>
  <img src="plugins/marketing/skills/one-pager/examples/acme-light.jpg" width="49%" alt="The Acme Pay one pager in light mode">
  <img src="plugins/marketing/skills/one-pager/examples/acme-dark.jpg" width="49%" alt="The Acme Pay one pager in dark mode">
</p>

`/marketing:dream` designs three new and different pages from the same content, each in light and dark.

<p>
  <img src="plugins/marketing/skills/dream/examples/acme/sheet.jpg" width="100%" alt="Three designs for Acme Pay, each in light and dark">
</p>

Acme Pay is a made-up company, and so are its figures.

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
| `bluefyn-film@bluefyn-videos` (bluefyn/bluefyn-film) | `promo-video@blue-skills`; the skill is `film`. The tools, the `bluefyn-film` CLI, the saved ElevenLabs key and the films folder are unchanged |
| bluefyn/design-skills: `bluefyn-design`, `bluefyn-one-pager`, `bluefyn-dream`, `bluefyn-copywriter` | `marketing@blue-skills`: `design`, `one-pager`, `dream`, `copywriter` |
| `bluefyn-unslop`, `bluefyn-bro`, backend's `unslop` and `bro` | `writing@blue-skills`: `unslop`, `bro` |
| `compliance:compliance-answer`, `compliance:compliance-auditor-review` | `compliance:answer`, `compliance:auditor-review` |

## Layout

```
.claude-plugin/marketplace.json       lists the plugins and their versions
plugins/<plugin>/.claude-plugin/plugin.json
plugins/<plugin>/skills/<skill>/SKILL.md
plugins/blue/commands/*.md            the /blue:* lifecycle commands
plugins/blue/hooks/                   BLUE's hooks: plan gate, task line, Linear owner, review cap, shared memory
plugins/promo-video/src, dist         the film tools (a local MCP server and the bluefyn-film CLI)
scripts/install.sh                    the checkbox installer
scripts/link-skills.sh                links skills for Codex and Cursor
scripts/check.test.mjs                the marketplace rules
docs/readme/                          the pictures on this page
```

## Changing a skill

1. Edit it under `plugins/<plugin>/skills/<name>/`, or add a folder there. A new plugin needs a folder, an entry in
   `marketplace.json`, a place in the `all` bundle's `dependencies` and in `NAMES` in `scripts/install.sh`.
2. Refer to files inside a skill by relative path (`references/x.md`), to a sibling skill as `../<name>/`, and to
   anything else in the plugin as `${CLAUDE_PLUGIN_ROOT}/...`. Never use `~/.claude/skills/...` or a path into another
   plugin: plugins install in separate folders. To use another plugin's skill, name it and add that plugin to
   `dependencies`.
3. Keep coding and non-coding apart (above). A skill that could fire on the same words as another one says which
   requests are not for it.
4. Bump `version` in the plugin's `plugin.json` and in `marketplace.json`. Claude Code updates a plugin only when its
   version changes.
5. Run `npm test` and `claude plugin validate .` before you push. To try changes before they're pushed:
   `scripts/install.sh --local`.

## What may go in

This repo holds the skills' eval fixtures, which include audit records. Keep it private. Never commit secret values,
customer data or personal data. Records list setting names, never values.
