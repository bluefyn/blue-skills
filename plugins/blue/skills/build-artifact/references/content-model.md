# Content model

How content is structured so the ⌘K palette can find it, the sidebar can navigate it, and every
fact can be traced to code. `assets/template.html` wires all of this up.

## Sections

```html
<section id="schemas" data-label="Schemas">
  <div class="sec-head"><h2>Schemas</h2><p class="lead">One sentence on what this section answers.</p></div>
  <h3 id="schema-turn">What the model receives on a chat turn</h3>
  …
</section>
```

- `id` is the anchor and the sidebar `href`; `data-label` is the name shown in search results.
- Every `h3` gets an `id`, so the palette indexes it as a sub-section.
- Add the section to the sidebar (`.nav-group a[href="#id"]`). Optional `<span class="n">12</span>`
  shows a count; keep counts in sync with the data arrays (or set them from JS).

## Search indexing

The palette builds its index on open from three sources:

1. Every `section[data-label]` (kind `Section`).
2. Every `section h3[id]` (kind `Section`, with the next sibling's text as context).
3. Every element with `data-k` (kind), `data-t` (title) and optional `data-x` (extra terms that
   are searchable but not shown).

Kinds used on the reference page (add your own; then map them in `GROUPS` in the script):

| `data-k` | Typical element |
|---|---|
| `Model`, `Agent`, `Tool`, `Feature`, `Integration` | Catalog rows |
| `Schema` | Code blocks, column tables, enum rows, status machines |
| `Surface`, `Concept`, `Practice`, `Term`, `Step` | Cards, list items, steps, glossary terms |
| `Skill`, `Command`, `Rule`, `Flag`, `Env`, `Mgmt` | Tooling and config rows |
| `Doc` | Docs index links |
| `Gap` | Known-gap rows |

Ranking: a term in the title scores 10 (+5 at a word start), in the body 1, and every term must
match somewhere. An exact title match gets +30. Results open by scrolling to the element and
flashing it; elements inside a closed `<details>` are opened first.

Keep `data-t` short and specific ("agent_tool_invocations columns", not "Table"). Put identifiers
in `data-x` when the visible title is prose.

## Data arrays and renderers

Anything with more than ~6 comparable rows belongs in a JS array with a renderer, not in
hand-written HTML. That keeps rows consistent, filterable and searchable.

```js
var CATALOG = [
  // [name, kind, description (backticks become <code>), model key, flag, flag default, code path]
  ['Copilot', 'Chat agent', 'Multi-tool analyst over the tool catalog', 'CHAT', 'agent', 'on', 'apps/core-api/src/app/agent/agent.service.ts'],
];
```

- `md()` turns backtick spans into `<code>` after HTML-escaping; use it for any data string
  that shows code. Use `esc()` for plain strings.
- Renderers emit `data-k` / `data-t` on each row so search picks them up.
- When a renderer runs again (filters), call `linkify(container)` afterwards. The palette
  rebuilds its index each time it opens, so re-rendered rows stay findable.

## Evidence links

```html
<a data-p="libs/ai-core/src/models.ts">models.ts</a>
<a data-p="libs/agent-core/src/definitions/">definitions/</a>             <!-- trailing slash = directory -->
<a data-p="libs/ai/src/services/agent-runner.service.ts" data-l="547">agent-runner.service.ts:547</a>
<a data-p="…" data-l="54-85">…</a>                                        <!-- line range -->
```

`linkify()` turns these into `https://github.com/bluefyn/backend/blob/<BRANCH>/<path>#L54-L85`
(`tree/` for directories) and opens them in a new tab. `BRANCH` is the page's `var BRANCH`,
`main` in the template; leave it there unless the whole page documents one branch.

Evidence that exists only on an unmerged branch links to that branch instead of `BRANCH`:

```html
<a data-p="libs/ai/src/services/document-type-judgment.service.ts" data-ref="feat/playground-document-judgments">…</a>
```

In a gap's evidence array, add the branch as a third element: `['path', 'lines', 'feat/branch']`.
`validate.py` checks those paths with `git cat-file` on `origin/<branch>`, and every other link on
`origin/<BRANCH>`, read from the page itself so the check always matches the link. Those are the
versions readers open, never your working tree or a local-only branch. Run `git fetch origin`
before validating; if the branch isn't on origin, ask the user to push it or drop the branch-only
link. If the branch may be deleted before readers open the page,
also say in the text that the evidence is branch-only. `validate.py` fails if a path does not
exist on `origin/<BRANCH>`, so a typo, or a file only on your branch, can't ship. Line anchors
point at the same ref as the link: verify them against `git show origin/<BRANCH>:<path>` (or
`origin/<branch>:<path>` for `data-ref` evidence) when the working tree differs.

## Status and honesty

- A feature that exists only on a branch gets a `branch` pill and names the branch.
- A flag that defaults off gets `ships dark`; staff-only features get `staff`.
- Ideas get `proposal` and a sentence saying they are not built.
- The hero ends with an as-of line: the date, the branch or commit read, and "counts drift; the
  registry, catalog and enum files are the sources of truth".

## Known gaps

The highest-value section for experienced readers. Each gap is one array entry:

```js
// [category, title, detail, evidence [[path, lines, branch?]...], fix-in-flight?, bullets?]
['Money', 'Extracted FX spreads bill zero',
  'The AR prompt tells the model to use `fx_spread`… so `PricingCalculatorService` returns 0.',
  [['libs/pricing-engine/src/calculator/calculators/calculator.factory.ts', '16-25']],
  'PR #1505 (open) extracts FX spreads as percent.'],
```

- Categories map to severity pills in `GAP_CATS`: Money (`sev-money`), Review and Memory
  (`sev-data`), Audit, Cost and Guardrails (`sev-ops`), Platform and Docs (`sev-docs`).
  Add categories as the topic needs.
- Order by how directly the gap touches money or customer data, then by blast radius.
- Every gap states the mechanism (what the code does), the consequence (what goes wrong) and the
  evidence (where). A gap without evidence is an opinion; leave it out or verify it.
- Group documentation drift into one entry with bullets, one per file.

## Code blocks

```html
<div class="code" data-k="Schema" data-t="AgentToolDefinition">
  <div class="code-h"><span class="fn">libs/agent-tools/src/types.ts (condensed)</span></div>
  <pre><code class="ts">…escaped code…</code></pre>
</div>
```

- Classes `ts`, `sh`, `md`, `json`, `tree` select the highlighter (none for `tree`).
- Escape `<`, `>` and `&` inside `<pre>`.
- Name the real source file in the header; say "(condensed)", "(trimmed)" or "(example)" when
  the code is not verbatim. Illustrative code that is not in the repo must say so.
- The copy button is added automatically.
