# Shader catalog: what exists

Check this before building anything. Paths are relative to the repo root. `libs/ui` components are imported from `@bluefyn/ui` (apps also re-export them through `@/components/ui`).

## Grounds (the pictures)

### `DawnSky` / `DawnAtmosphere`: interactive, the Dawn sky
- `libs/ui/src/components/glass/dawn-sky.tsx`, `dawn-atmosphere.tsx`, `atmosphere-renderer.ts`, `pointer-field.ts`, `frame-clock.ts`
- **What it is**: domain-warped fbm noise in six Atmosphere stops (cool upper-left to warm lower-right), drifting on its own clock. The pointer stirs a stable-fluids smoke sim (Stam 1999): wisps curl and thin out over about 3s, and the washes bend along the flow. A resting cursor leaves a faint gleam.
- **Reserved for AI and agent surfaces, and the hero of each Integrations tab.** Dawn is the brand's AI exception: AI cost, agents, release and tour decks. The Integrations tabs all open on it (`.claude/rules/integration-tabs.md`).
- `DawnSky` is the **only** way to mount it: `absolute inset-0 -z-10`, still gradient `DAWN_SKY_STILL` underneath, `DawnAtmosphere` fading in over 700ms. Props: `pointerTarget`, `className`, `speed`, `veil`.
- `DawnAtmosphere` is the lifecycle: the still picture under reduced motion, lazy `import('./atmosphere-renderer')`, hover-only pointer listeners on `pointerTarget`, `data-state=still|live`, coordinates relative to its own box.
- **Follows the theme.** Light mode: the six Atmosphere stops (per look), text Ink. Dark mode: one Bluefyn blue sky for both looks (`DAWN_ATMOSPHERE_DARK_STOPS`, dark mist `DAWN_ATMOSPHERE_DARK_MIST`, `dark:` stills in `DAWN_SKY_STILL` / `DAWN_SKY_MIST`), text `#EBEBEB` through a scoped rule in `styles/smoke.css`. `atmospherePalette(look, theme)` picks the palette; contrast for both is pinned in `dawn-atmosphere.test.tsx`.
- **The veil** (`veil: 'veiled' | 'lifting' | 'clear'`, from the host's loading state): while `veiled` the renderer draws the field in the two colourless `DAWN_ATMOSPHERE_MIST` tones (Mist deepened, Paper; both looks, ≥7:1 against Ink) and feeds the smoke sim ambient splats along a slow Lissajous path, so it rolls without a pointer. On `lifting` the `u_bloom` uniform eases 0→1 over 1800ms and the colour seeps back through the field's own noise, cool regions first. At bloom 1 the mist mix is skipped, so a clear sky draws exactly as before. The still under a veiled sky is `DAWN_SKY_MIST`, plus a `.dawn-mist` layer (`data-veil`) under the canvas that crossfades out on the lift. Don't set `veil` by hand: hosts drive it.

### `Silk`: static, brand-coloured card header
- `libs/ui/src/components/glass/silk.tsx` + material `libs/ui/src/styles/silk.css`
- **What it is**: a pure-CSS still field reverse-engineered from openai.com news tiles. Three tones of one hue (deep bottom-left, mid body, light top-right), one broad soft fold, film grain (`feTurbulence` data-URI, soft-light, `--silk-grain: 0.62`), no edge. No canvas, so a row of them costs nothing.
- Props: `palette: SilkPalette {deep, mid, light, glint?}` plus native div props. `silkStyle(palette)` puts the `--silk-*` vars on a card root so the body can echo the hue (`text-(--silk-deep) dark:text-(--silk-light)`).
- Text on it is **white in both themes** (palettes are deep by contract).
- Worn by: AI spend drawers and sheets (`features/ai-spend/**`: customer, feature, calls, key drawers, settings, import-teams), the AI cost dashboard widgets (`ai-cost-silk-card.tsx`), integration cards (`billing-integrations/integration-card.tsx`), unattended agents (`integrations/agent-keys/unattended-agents.tsx`).
- Taste calls on record: a watercolour pass was rejected ("silk cards were better"). Keep it smooth and low-contrast, and never bring back a hard crease or a displacement filter.

### `ShaderBackground`: static or animated, Paper Design variants
- `libs/ui/src/components/motion/shader-background/base.tsx` (beui port, `@paper-design/shaders-react` 0.0.80)
- **What it is**: 21 Paper shaders behind one `variant` prop, each typed with its own props. Four paint a single frame (`dot-grid`, `waves`, `static-mesh-gradient`, `static-radial-gradient`, per `VARIANT_ANIMATES`). The rest animate on a `speed` uniform.
- Lazy chunk through `React.lazy`. Under reduced motion, animated variants don't mount (still surface instead) and still variants keep painting. `fallbackClassName` is the still surface and the Suspense fallback.
- No pointer input. **No product call site today** (stories only, `Motion/Shader background`). It's the cheapest path to a new *animated* look in brand colours.
- Gotcha: Paper's `ShaderMount` vertex shader declares `u_resolution` at `mediump`. A custom `highp` fragment fails to LINK ("Precisions of uniform differ"), and the mount then throws `getAttribLocation … not of type WebGLProgram`, leaving a 300×150 canvas. Paper also prepends `<style data-paper-shader>` to `<head>`, so scope any `[data-paper-shader]` query to your card.

### `login-aurora` (CSS keyframes): animated, legacy
- `libs/ui/src/styles/login-aurora.css`, used only by `apps/web/src/features/product-tour/scenes/cta-scene.tsx`
- Blurred blobs drifting on CSS keyframes. Both sign-in screens (web and admin) now show the record tower instead of a sky. Don't use it for new work. A CSS-animated field is only worth it where a WebGL context isn't allowed.

### `dust.ts`: one-shot GPU transition, not a ground
- `apps/web/src/features/tour-deck/dust.ts` (+ `use-dust.ts`)
- Turns a captured picture into a few hundred thousand GPU points that lift and fade over 1100ms when the tour deck changes section. It's an example of a time-boxed effect: the canvas exists only for the transition, `DustFieldError` for allocation failure, and grain count capped (`MAX_GRAINS`). It isn't a surface to reuse.

## Hosts (the designs that wear a ground)

| Host | Ground | File | Used for |
|---|---|---|---|
| `ShaderCard` | DawnSky | `libs/ui/src/components/glass/shader-card.tsx` | The AI cost / agent hero card: `role="region"` + `label`, owns the padded content column (`contentClassName`), Ink text, panes in `GlassPanel`, and the loading state (`loading`, `emerge`, below). Used by AI spend overview, product overview, briefing, limits, onboarding, person view, the dashboard masthead and AI cost widget, the hero of every Integrations tab (`integrations/integration-tab/integration-hero.tsx`) |
| `ShaderHeader` (+ `ShaderHeaderPill`) | DawnSky | `libs/ui/src/components/glass/shader-header.tsx` | The sky as a card's header band on AI insight cards and tabs (provider alerts/intelligence, unmatched events, loan, FX benchmarking insight, renegotiation report), sizes `sm`/`md`/`lg`, icon tile + copy + trailing pill. The sky is laid at hero aspect (`aspect-[97/20]`) and the band is a window onto its top edge, because a field drawn in height units squashes into streaks in a thin strip. Carbon glass (`dark` class) for tile and pills. A few per screen, never in a list |
| Release / tour decks | DawnSky | `apps/web/src/features/feature-updates/release-deck.tsx`, `release-index.tsx`, `tour-deck/tour-deck.tsx` | `ground={(host) => <DawnSky pointerTarget={host} />}` render prop, so the deck owns the host ref |
| Silk card headers | Silk | the files listed under `Silk` | `Card className="gap-0 py-0"` (never `size="sm"`) + `style={silkStyle(palette)}`, `<Silk palette className="flex min-h-28 items-end p-5">` as the first child |

### The loading state (both Dawn hosts)

Every Dawn host with data to load uses this, never pulse bars, pulsing glass, a `Skeleton` drawn instead of the card, or a spinner in the band.

- `loading` is the first load (a query's `isLoading`, never `isFetching`). The host sets `aria-busy` and `data-smoke="veiled"`, and its sky turns to mist. When the load ends the host goes `lifting` (colour seeps back, and each top-level child of the content column condenses out of a 14px blur, one after another), then drops `data-smoke`.
- `emerge` is read at mount, for a host that replaces a loading placeholder that was a different element (a page that drew the card's slot in smoke, or one that resolves into one of several cards). It mounts in mist and lifts at once. The call site passes `emerge={useReplacesPlaceholder(isLoading)}` (from `glass/`), so a card mounted from a warm cache appears plainly. Before reaching for it, check whether the placeholder can be the same card with `loading`: when both branches put the host at the same place in the tree, React keeps it and no `emerge` is needed.
- Timing lives in `glass/smoke-veil.ts` (pure, tested) and `glass/use-smoke-veil.ts` (the hook): a load under 200ms never veils, a veil stands at least 700ms, the lift takes 1800ms. The content starts condensing the moment the load ends, even while the sky's veil still stands its minimum, so nothing on the card goes blank waiting for the colour. A column whose blocks sit in one wrapper (a live region, a grid) marks it `shader-smoke-group`, and its children condense in its place.
- Placeholders inside a veiled host are `ShaderSmoke` wisps (below), laid in the shape of what's coming. Keep the loading view's copy, ARIA (`role="status"`, live regions) and actions; only the placeholders change.
- Reduced motion: no canvas, the mist crossfades out by opacity, content appears without blur, and the wisps only breathe.

## Companions

- **`GlassPanel`** (`glass/glass-panel.tsx`, material `styles/glass.css`): the tinted, blurred pane for content laid on any ground. `raised` is a second sheet (no blur), `asChild` puts the material on the child. No border, shadow or rim (measured). It brings back the theme foreground, so panes flip with the theme while the ground underneath doesn't. Fallbacks for no `backdrop-filter` and `prefers-reduced-transparency` are built in.
- **`ShaderSmoke`** (`glass/shader-smoke.tsx`, material `styles/smoke.css`): the placeholder wisp for a veiled Dawn host. A faint Ink body under a drifting white haze, feathered to nothing at every edge, `aria-hidden`. `shape="line"` (default) for text and figures, `shape="block"` for a pane-sized puff; size it with `className`. The same in both themes, and it reads on the pale mist as well as on a `GlassPanel`. CSS only, no canvas per wisp.
- **`createPointerField`** (`glass/pointer-field.ts`, exported): the pure eased-pointer model any interactive ground reuses.
- **`createFrameClock`** (`glass/frame-clock.ts`, not exported from the barrel yet; export it when a second renderer needs it).
- **Storybook**: `Surfaces/Glass` (sky, card, header, doorway, `Loading` with a toggle, `Emerge`), `Surfaces/Silk`, `Motion/Shader background`.
