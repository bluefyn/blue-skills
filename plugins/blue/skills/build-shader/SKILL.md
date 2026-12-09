---
name: build-shader
description: Build or change a shader surface in the Bluefyn UI, such as the Dawn sky behind AI cost and agent cards, the still Silk header, Paper Design backgrounds, or a new WebGL/GLSL or CSS "picture" field. Use when someone runs /blue:build-shader or asks for a shader, WebGL or GLSL effect, animated or living background, gradient field, mesh gradient, silk or brand-coloured header, mouse or hover reactive background, smoke, noise or grain surface, or when touching ShaderCard, ShaderHeader, DawnSky, DawnAtmosphere, atmosphere-renderer, Silk, SILK_PALETTES or ShaderBackground.
---

# Build shader

A shader here is a **picture surface**: a field of colour that sits behind content and never carries meaning. Every one we have follows the same contract, so a new one plugs into cards, headers and asides like the existing ones. This skill gets you to the cheapest surface that does the job, built from the brand palette, shipped as a component.

Read before you start:
- `references/catalog.md`: what exists, where it is, which component wears it. **Reuse before building.**
- `references/palettes.md`: the brand colour schema as shader palettes, and the contrast contract.
- `references/renderer.md`: custom WebGL2 renderer anatomy, pointer interaction, performance budget, known bugs. Only for a custom GLSL surface.
- `references/verification.md`: tests, Storybook, live checks and the evidence to show.

## The three types

| Type | Moves? | Answers the pointer? | Built with | Cost | Per screen |
|---|---|---|---|---|---|
| **Static** | No | No | CSS material (gradients + SVG grain), like `Silk`. Paper static variants through `ShaderBackground` only when CSS can't draw it | No canvas (CSS) or one frame | Unlimited (CSS). A row of cards is fine |
| **Animated** | Own GPU clock | No | `ShaderBackground` Paper variant with brand colours, or a custom renderer | One WebGL context, rAF loop | One hero, a few bands at most |
| **Interactive** | Own clock + pointer | Hover, eased (presence, drift, splats) | Custom renderer + `pointer-field` + `frame-clock`, like `DawnAtmosphere` | One context + pointer listeners | One hero |

Pick the lowest type that meets the brief. Motion has to earn its place (frontend-design: "use non-user-triggered motion sparingly"), and every canvas costs GPU time and counts against the browser's WebGL context limit (about 16 a page, and the oldest gets lost).

## Decision ladder

Stop at the first step that fits.

1. **Reuse a surface.** An agent or AI surface gets `ShaderCard` (hero) or `ShaderHeader` (band). A full-bleed aside gets `DawnSky`. A brand-coloured card header gets `Silk` with a `SILK_PALETTES` entry or a new palette. Most requests end here with a new palette or a new host component, not a new shader.
2. **New palette on an existing material.** A palette is data (`references/palettes.md`). A new brand hue is a new `SilkPalette`. A new mood for the field is a new stops array passed in, never a forked renderer.
3. **Static, new material.** Write it in CSS like `styles/silk.css`: a `@utility` painted from `--<name>-*` custom properties, plus a grain layer. No canvas, no JS, unlimited copies.
4. **Animated, no pointer.** Try a Paper variant through `ShaderBackground` (`mesh-gradient`, `grain-gradient`, `warp`, `swirl`…) fed brand stops. It's already lazy-loaded, reduced-motion aware and typed per variant.
5. **Interactive, or a look no Paper variant draws.** Custom WebGL2 renderer on the `DawnAtmosphere` architecture (`references/renderer.md`). Before writing the second custom renderer, move the shared plumbing out of `atmosphere-renderer.ts` (shader compile/link, uniform lookup, quad, loop, observers, context loss) into a shared module both import. Copying it is not allowed (atomic-design: promote, don't copy).

## The component contract

All three types ship as **two layers**, so the shader stays reusable and each design wears it its own way:

**1. The ground** is the shader itself (`DawnSky`, `Silk`, `ShaderBackground`):
- Fills the nearest positioned ancestor and sits under the content (`absolute inset-0 -z-10`), `aria-hidden`, `pointer-events-none` when it's a layer.
- `data-slot="<name>"`. Animated grounds also set `data-state="still" | "live"` so tests and live checks can read the state.
- **The still picture is painted first and stays underneath**: a CSS gradient in the *same stops* as the GLSL. It's what loads first, what reduced motion shows, what a device without WebGL2 shows, and what's left after a lost context. The canvas fades in over it (700ms) after its first frame, so it never pops in.
- Props are data, not code: `palette` / `stops`, `speed` (animated), `pointerTarget` (interactive), `className`, `fallbackClassName`.
- The WebGL runtime loads through dynamic `import()` (custom) or `React.lazy` (Paper). Never import it from module scope in anything the `@bluefyn/ui` barrel reaches.

**2. The hosts** are the design pieces that wear the ground (`ShaderCard`, `ShaderHeader`, the decks, silk card headers):
- `relative isolate overflow-hidden` plus the radius. Without `isolate`, the ground's `-z-10` drops behind the page.
- Paint the same still class on the host too, so not even the first frame is bare.
- Pass its own ref as `pointerTarget`. The canvas sits behind the content and never gets events itself.
- Owns the content layout (the padded column, the icon/copy/trailing grid) so call sites only pass content. It adjusts through `contentClassName`.
- Owns the **text-colour contract**: text laid on a picture follows the picture. White on Silk in both themes. On Dawn, Ink in light mode and light in dark mode, where the sky is Bluefyn blue (`styles/smoke.css` re-points the ink tokens, so hosts keep `text-ink`). Content that needs its own ground goes in `GlassPanel`, which brings back the theme foreground. Pills and tiles on a bright sky use the `dark` class for Carbon glass (`ShaderHeader`).
- Region semantics when it's a region (`role="region"` + `aria-label` from a required `label` prop).

One ground, many hosts: `DawnSky` is worn by `ShaderCard`, `ShaderHeader`, the release deck and the tour deck. A new design that needs the sky gets a new host, not a new sky.

## Where it lives

- Shared grounds and hosts: `libs/ui/src/components/glass/` (Dawn, Silk, glass) or `libs/ui/src/components/motion/shader-background/` (Paper). Materials go in `libs/ui/src/styles/<name>.css`, imported once by `styles/styles.css` like `glass.css` and `silk.css`. Export from the folder's `index.ts`. `components/index.ts` re-exports it into `@bluefyn/ui`.
- A host used by one feature only lives in that feature (`apps/web/src/features/<feature>/…`). It moves to `libs/ui` when a second caller shows up.
- A renderer is split like Dawn's. `<name>-renderer.ts` has no React (host element in, canvas out, a `{ …, dispose }` handle back). `<name>.tsx` owns the lifecycle, reduced motion and events. Pure modules (`frame-clock.ts`, `pointer-field.ts`, splat maths) stay separate so they can be tested without a GPU.
- Palettes are exported constants next to the ground (`DAWN_ATMOSPHERE_STOPS`, `SILK_PALETTES`), or next to their content when they're a partner's (`PROVIDER_SILK` beside the provider logos).

## Non-negotiables

- **Reduced motion**: an animated or interactive ground doesn't mount at all (`useReducedMotion()` from `motion/react`). The still picture is the whole surface. A static ground stays as it is, because reduced motion means less motion, not less picture.
- **Touch**: pointer response is hover-only (`matchMedia('(hover: hover)')`, ignore `pointerType === 'touch'`). On a phone the field just drifts.
- **Pauses**: stop the loop when the surface is off screen (IntersectionObserver). A hidden tab already suspends rAF. A simulation stops a few seconds after the last input.
- **Never touch the loop's last-frame time from an event handler.** Use `createFrameClock`. That one mistake froze the Dawn sky whenever the mouse moved (`references/renderer.md`).
- **Colours**: hex literals in TS because they feed GLSL uniforms, each commented with the brand token it comes from, and contrast pinned by a test. No colour hard-coded inside GLSL.
- **Errors**: shader compile or link failures throw a named error class (`AtmosphereRendererError` pattern, repo rule 4). The component catches it, logs through `logger` from `@bluefyn/ui-utils` (never `console`) and keeps the still picture.
- **Budgets** (live canvas): render at 0.6× device pixels with DPR capped at 2 and a total pixel cap. Context options `alpha:false, antialias:false, depth:false, stencil:false, powerPreference:'low-power'`. Glass blur over a live canvas stays at or below 20px (`--glass-blur` is 16px).

## Build steps

1. Write the brief in one line: type, host(s) it goes in, palette, what the pointer does (if anything). Check the brief against frontend-design. One bold surface per screen.
2. Walk the decision ladder. If you can reuse, the work is a palette and/or a host. Skip to step 5.
3. Palette first (`references/palettes.md`): stops from the brand schema, plus a still gradient in the same stops and a contrast test against the text colour that sits on it.
4. Build the ground: CSS material (static), `ShaderBackground` preset (animated), or a custom renderer (`references/renderer.md`).
5. Build or extend the host(s): the layout, the text-colour contract, the `pointerTarget` ref, `label`.
6. Export it, add a story under `Surfaces/<Name>` (still, live and a host in context, light and dark), and write the tests (`references/verification.md`).
7. Verify live and show evidence: a screenshot of the surface on its real page in both themes, `data-state="live"` read from the DOM, no WebGL errors in the console, and for interactive surfaces the pointer response.
