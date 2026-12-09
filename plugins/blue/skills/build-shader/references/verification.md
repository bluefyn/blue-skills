# Verifying a shader

A shader you haven't seen move isn't done. AGENTS.md "Claims need evidence" applies: a passing `tsc` or a jsdom test says nothing about pixels.

## Unit tests (vitest, `libs/ui`)

```bash
pnpm nx test ui -- <file-or-folder-pattern>
```

jsdom has no WebGL, so tests cover the contract around the GPU and the pure parts:

| Type | Test | Model file |
|---|---|---|
| Static (CSS) | `data-slot`, the material class, the palette written to `--<name>-*` custom properties, grain `aria-hidden` and `-z-10`, `className`/`style` merge keeps the material, every catalogue palette complete (`/^#[0-9A-F]{6}$/`) | `glass/silk.test.tsx` |
| Animated / interactive ground | Stub `window.matchMedia` to `matches: true` (reduced motion) so the renderer chunk never loads: the still surface renders with `data-state="still"` and the fallback class, and there is no `canvas` | `glass/dawn-atmosphere.test.tsx`, `glass/dawn-sky.test.tsx` |
| Host | Region role + label, the still class on the host, ground present and `aria-hidden`, content column classes, `contentClassName` merge | `glass/shader-card.test.tsx`, `glass/shader-header.test.tsx` |
| Pure modules | Frame clock (wake-ups while running don't shrink the step, clamped step), pointer field (snap on first sighting, presence fade, `settled()`), stroke maths (bounded splats, capped impulse) | `glass/frame-clock.test.ts`, `glass/pointer-field.test.ts`, `glass/atmosphere-renderer.test.ts` |
| GLSL source | The exported fragment string declares every uniform the renderer sets (`/uniform (?:\w+ )+u_name\b/`), contains no backtick or `$`, and starts with `#version 300 es\n` | `glass/atmosphere-renderer.test.ts` |
| Palette | Contrast against the fixed text colour (≥ 4.5:1), luminance ordering for tone palettes | `glass/dawn-atmosphere.test.tsx`, `apps/web/src/features/billing-integrations/integration-data.test.ts` |

Types: `pnpm nx typecheck ui` covers `tsconfig.lib.json` only. Stories and tests need `pnpm verify:types` (or `tsc -p libs/ui/tsconfig.spec.json`). `libs/ui/tsconfig.spec.json` has no `DOM.Iterable`, so use `Array.from(nodeList)`, never `for…of` over a `NodeList`.

## Storybook

Every ground gets stories under `Surfaces/<Name>`: the ground alone, the ground inside each host with real copy and `GlassPanel` panes, and a palette catalogue when there is one. Flip the toolbar theme to check both. Run it detached (the Browser pane can't exec inside `~/Documents`):

```bash
cd libs/ui && nohup ../../node_modules/.bin/storybook dev --no-open --port 6006 > /tmp/storybook.log 2>&1 &
```

Open `http://localhost:6006/iframe.html?id=surfaces-<name>--<story>&viewMode=story`, adding `&globals=theme:dark` for dark. The story iframe's first `<button>` is a Storybook control, so target buttons by text. `/fonts/Geist-Variable.woff2` 404s there are pre-existing.

## Live check in the app

The user reviews on `http://localhost:4000`. Check which worktree is serving it (find the listener with `lsof -iTCP:4000 -sTCP:LISTEN`, then check its cwd) before you trust what you see. The web app's `nx serve` doesn't hot-reload `libs/` edits, so restart that one service.

1. **It renders.** Screenshot the real page in light and dark, with the shader in its host and real content on it.
2. **It went live.** Read the state from the DOM, not the screenshot:
   ```js
   [...document.querySelectorAll('[data-slot="dawn-atmosphere"]')].map((el) => ({ state: el.dataset.state, canvas: el.querySelector('canvas')?.width }))
   ```
   Then check the console for the renderer's `logger.error` (compile or link failures) and WebGL warnings.
3. **Pointer (interactive).** Dispatch synthetic moves on the host and screenshot during the stir:
   ```js
   const host = document.querySelector('[data-slot="shader-card"]'); const r = host.getBoundingClientRect();
   for (let i = 0; i <= 40; i++) host.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: r.left + (r.width * i) / 40, clientY: r.top + r.height / 2 }));
   ```
4. **Frame budget.** Sample frame intervals while abusing the pointer (about 12 moves per frame). The average (the script's result, in ms) should stay at the display's frame time (≈16.7ms at 60 Hz):
   ```js
   await new Promise((done) => { const t = []; let last = performance.now(); const tick = (now) => { t.push(now - last); last = now; t.length < 180 ? requestAnimationFrame(tick) : done(t.reduce((a, b) => a + b) / t.length); }; requestAnimationFrame(tick); });
   ```
5. **Fallbacks.** Reduced motion and no-WebGL2 are covered by the unit test. If a person needs to see it, ask the user to turn on macOS Reduce motion and look; don't change system settings yourself.

### Automated-browser traps

- **Hidden tabs freeze rAF.** The Chrome MCP tab and the Browser pane often report `document.hidden === true` (an occluded window, or another tab in front). rAF is suspended and timers throttle to 1/s, so a screenshot shows the still picture or a half-faded canvas. A screenshot or zoom action makes the tab visible for a moment, so take two in a row, and trust `data-state` over pixels.
- **framer-motion freezes too** (BloomCard morphs, fades). To see end states, import the app's exact motion module (fetch a module's transformed source, regex `motion_react.js?v=<hash>`, import that URL) and set `MotionGlobalConfig.skipAnimations = true`. A URL with a different query is a different module instance.
- **Batched type/click races** in Chrome: pace interactions as separate calls when React state has to commit in between.

## Evidence to show before calling it done

- The test command and its output (pass counts).
- Screenshots: light and dark, in the real host on the real page (not only Storybook).
- `data-state="live"` read from the DOM, a clean console, and for interactive surfaces a screenshot mid-stir.
- What wasn't verified, said plainly (for example "reduced motion only checked in jsdom").
