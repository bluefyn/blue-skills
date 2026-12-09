# Custom WebGL2 renderer

Only for step 5 of the decision ladder: an interactive surface, or a look no Paper variant draws. The reference implementation is the Dawn sky. Read `libs/ui/src/components/glass/atmosphere-renderer.ts` (renderer), `dawn-atmosphere.tsx` (React lifecycle), `frame-clock.ts` and `pointer-field.ts` (pure models) before writing one.

**Shared plumbing first.** `compileShader`, `createProgram` (with uniform lookup), the fullscreen quad, the `frame`/`schedule`/`wake` loop, the observers and the context-loss handlers live privately inside `atmosphere-renderer.ts`. The second custom renderer moves them into a shared module (for example `libs/ui/src/components/glass/webgl.ts`, exported for tests) and both renderers import it. Export `createFrameClock` from `glass/index.ts` at the same time.

## File split

| File | Owns | React? |
|---|---|---|
| `<name>-renderer.ts` | The canvas, the context, programs, render targets, the loop, observers, context loss, `dispose`. Host element in, handle out | No |
| `<name>.tsx` | Reduced motion, lazy `import()` of the renderer, pointer listeners, `data-state`, the still fallback, props passed to renderer setters | Yes |
| `frame-clock.ts`, `pointer-field.ts`, splat maths | Timing, easing, turning a stroke into impulses. Pure, unit-tested | No |

## Renderer skeleton (abridged)

```ts
import { logger } from '@bluefyn/ui-utils';
import { createFrameClock } from './frame-clock';

export type Rgb = [number, number, number];
export type FieldRendererOptions = { stops: readonly Rgb[]; speed?: number; onFirstFrame?: () => void };

// ── Tuning ── every knob a named constant at the top, with its unit and why
const RESOLUTION_SCALE = 0.6;          // soft focus is the look, and it's a third of the fill cost
const MAX_DISPLAY_PIXELS = 1400 * 800;
const MAX_STEP_S = 1 / 30;             // a stalled frame can't fling the picture
const TIME_OFFSET_S = 40;              // start mid-motion, not at t=0

// Exported so a test can check its uniforms and characters.
export const FIELD_FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform vec2 u_resolution;
uniform float u_time;
uniform vec3 u_stops[4];
in vec2 v_uv;
out vec4 fragColor;
void main() {
  // Field units: height is 1, y is up, x runs to the aspect ratio.
  vec2 p = vec2(v_uv.x * u_resolution.x / u_resolution.y, v_uv.y);
  vec3 col = u_stops[0]; // … the picture …
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * (2.0 / 255.0); // dither
  fragColor = vec4(col, 1.0);
}
`;

export class FieldRendererError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'FieldRendererError';
  }
}

export function createFieldRenderer(host: HTMLElement, options: FieldRendererOptions) {
  const canvas = host.ownerDocument.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity 700ms ease-out;';
  canvas.setAttribute('aria-hidden', 'true');

  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) return null; // the component keeps the still picture

  host.appendChild(canvas);
  const view = host.ownerDocument.defaultView;
  const frames = createFrameClock(MAX_STEP_S);
  let rafId = 0, clock = TIME_OFFSET_S, speed = options.speed ?? 1;
  let disposed = false, contextLost = false, inViewport = true, revealed = false;

  const resize = () => { /* DPR ≤ 2 × RESOLUTION_SCALE, capped at MAX_DISPLAY_PIXELS; false while the host has no size */ return true; };
  const draw = () => { /* bind program, set u_* (locations looked up once at link), draw the quad */ };
  const running = () => !disposed && !contextLost && inViewport;

  const frame = (now: number) => {
    rafId = 0;
    if (!running()) return frames.stop();
    if (!resize()) return schedule();
    const { step } = frames.tick(now);
    clock = TIME_OFFSET_S + ((clock - TIME_OFFSET_S + step * speed) % 3600); // wrap hourly: float precision
    draw();
    if (!revealed) {
      revealed = true;
      canvas.style.opacity = '1';
      options.onFirstFrame?.();
    }
    schedule(); // a static WebGL field skips this: it redraws only when wake() comes from the ResizeObserver
  };

  const schedule = () => {
    if (rafId !== 0 || !running() || !view) return;
    rafId = view.requestAnimationFrame(frame);
  };

  // Events, resizes and visibility changes all land here, and while the loop runs it must do NOTHING.
  const wake = () => {
    if (rafId !== 0) return;
    frames.start(performance.now());
    schedule();
  };

  const resizeObserver = new ResizeObserver(() => wake());
  resizeObserver.observe(host);
  const intersection = view && 'IntersectionObserver' in view
    ? new view.IntersectionObserver(([entry]) => { inViewport = entry?.isIntersecting ?? true; wake(); })
    : null;
  intersection?.observe(host);

  const handleContextLost = (event: Event) => { event.preventDefault(); contextLost = true; /* cancel rAF, frames.stop() */ };
  const handleContextRestored = () => { contextLost = false; /* rebuild programs + targets */ wake(); };
  canvas.addEventListener('webglcontextlost', handleContextLost);
  canvas.addEventListener('webglcontextrestored', handleContextRestored);

  try {
    /* build programs: compile + link, throw FieldRendererError with the info log on failure */
  } catch (error) {
    logger.error('[field] WebGL programs failed to build, keeping the still picture', error);
    canvas.remove();
    return null;
  }

  wake();

  return {
    setSpeed(next: number) { speed = next; },
    dispose() {
      disposed = true;
      if (rafId !== 0) view?.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      intersection?.disconnect();
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      /* delete programs, buffers, textures, framebuffers */
      canvas.remove(); // never gl.getExtension('WEBGL_lose_context').loseContext(): a StrictMode remount would get a dead context
    },
  };
}

export type FieldRenderer = NonNullable<ReturnType<typeof createFieldRenderer>>;
```

## React component (`<name>.tsx`)

Mirror `dawn-atmosphere.tsx`:
- `const reduce = useReducedMotion() ?? false`. When it's true, the effect returns early and nothing mounts.
- One `useEffect` keyed on `[reduce, pointerTarget]`: attach pointer listeners (interactive), `import('./<name>-renderer').then(…)` guarded by a `cancelled` flag, and clean up by removing listeners, calling `dispose()` and resetting `live`.
- Props that change often (`speed`, palette) go through renderer setters in their own effect, not by rebuilding. Keep a ref (`speedRef`) so a renderer built after the async chunk lands starts from the current value.
- Render a single host `div` with `data-slot`, `data-state={live ? 'live' : 'still'}` and `cn('relative h-full w-full bg-muted', className, fallbackClassName)`. The renderer appends its canvas into it.
- Wrap it in a ground component (the `DawnSky` shape): `absolute inset-0 -z-10`, the still class, the 700ms `motion-safe:fade-in-0`.

## GLSL conventions

- `#version 300 es` on the first line, `precision highp float;` in **every** stage (vertex and fragment must agree on shared uniforms).
- Fullscreen quad: the vertex attribute `a_position` becomes `v_uv`. Uniforms are named `u_*`, and colours are always uniforms (`u_stops[N]`, `u_light`).
- Coordinates are in **field units**: height 1, y up, x to the aspect. The pointer model uses the same units, so no aspect maths happens on either side.
- Shared GLSL chunks (`NOISE_GLSL`: hash, quintic value noise, 4-octave rotated fbm) are interpolated with `${CONST}` from module constants only. The final string must contain no backtick or `$` (a test checks).
- Look up uniform locations once at link time (an `ACTIVE_UNIFORMS` loop that exposes `name[0]` as `name`). Every `get*` call is a synchronous GPU round trip.
- Keep the field sparse and slow (Dawn: `u_time * 0.11`, low-frequency domain, two-level warp). The brief is "atmospheric and unhurried", never marble.
- Dither long pastel ramps (2/255) against 8-bit banding.

## Interaction (interactive type)

- **Listen on the host's `pointerTarget`**, never on the canvas (it's behind the content). Convert to field units relative to the *ground's own box*: `x = (clientX - rect.left) / rect.height`, `y = 1 - (clientY - rect.top) / rect.height`. A header band's sky is taller than the band.
- **Hover only**: attach listeners only when `matchMedia('(hover: hover)').matches`, and return early on `pointerType === 'touch'`. Use `{ passive: true }`, and handle `pointerleave` and `pointercancel`.
- **Ease the pointer** with `createPointerField` (`follow`, `driftFollow`, `presenceIn/Out`, `maxDrift`). It's frame-rate independent (`1 - e^(-rate·dt)`), snaps on first sighting, and fades presence on leave. Feed `u_pointer` + `u_pointerPresence` from `field.step(elapsed)`.
- **Bound the work per frame, not per event**: collect the latest pointer position and stamp at most one stroke segment per frame (`splatsAlong`: ≤ 24 splats spaced 0.05 apart, impulse capped). A 1000 Hz mouse costs the same as a 60 Hz one.
- **Strokes time out** (200ms) so a pointer coming back doesn't streak from where it left.
- **Stop what's idle**: a simulation steps only for about 5s after the last splat. A field that's otherwise still (static picture plus pointer response) stops the loop once `field.settled()` and wakes on the next `pointermove`.
- **Simulations on half-float grids** (`RG16F`/`R16F`) need `EXT_color_buffer_float` or `EXT_color_buffer_half_float`. Without one, draw the field without the effect. Clamp velocity and density, scrub NaN/Inf in advection, keep grids under about 100 cells tall with square cells, and rebuild them on aspect change.

## Budgets

| What | Budget |
|---|---|
| Display resolution | 0.6 × min(DPR, 2), capped at 1400×800 pixels |
| Live canvases | One hero per screen. Header bands: a few, each pausing off screen. Never one per list row (≈16-context browser limit, oldest lost) |
| Sim | Velocity grid 96 tall, dye 192 tall, 14 Jacobi iterations, steps only while active |
| Per-frame CPU | ≈ 0.1ms on the Dawn sky under a 12-events-per-frame pointer abuse driver |
| Frame step | Clamped to 1/30 s |
| Glass over a live canvas | `backdrop-filter` blur ≤ 20px (16px today). Raised panes skip the blur |
| Bundle | Renderer in its own chunk (dynamic `import()`), nothing WebGL in the main bundle |

## Bug log (each one shipped once)

| Symptom | Cause | Fix |
|---|---|---|
| Animation freezes while the mouse moves, harder the faster it moves | `wake()` on every `pointermove` reset the last-frame timestamp, so each frame measured about 1ms | `createFrameClock`: the clock starts only from idle, and `wake()` is a no-op while the loop runs |
| Field goes black or NaN after vigorous stirring | Vorticity term fed back until the half-float grids overflowed | Clamp velocity (6) and dye (4), scrub NaN/Inf in advection, damp confinement near the cap, cap splats per frame |
| Blank surface after a StrictMode remount | `dispose()` called `loseContext()`, so the remount got the same lost context | Never call it. `canvas.remove()` and let GC reclaim it |
| Paper mount throws `getAttribLocation … not of type WebGLProgram`, 300×150 canvas | Paper's vertex shader has `mediump u_resolution`, our fragment `highp`, so the link fails | Custom GLSL goes in our own renderer, not in `ShaderMount` |
| A thin header shows streaks | The field is drawn in height units and a strip squashes it | Lay the ground at hero aspect and let the band be a window (`bottom-auto min-h-full aspect-[97/20]`) |
| Ground invisible, page shows through | Host has no stacking context, so `-z-10` drops behind the page | `isolate` on the host |
| Speed prop ignored on first load | Renderer built after the async chunk with the speed from when the effect ran | `speedRef` read at build time + `setSpeed` effect |
| Streak across the card on re-entry | The stroke resumed from the last position | Reset the stroke after a 200ms gap or on leave |
| Banding on pastel ramps | 8-bit output | 2/255 hash dither |
| Drift jitters on long-lived tabs | Float precision of a large `u_time` | Wrap the clock hourly with an offset |
| Strip above a bleed silk header | `Card size="sm"`'s `data-[size=sm]:py-4` survives `twMerge` | Don't use `size="sm"` on a card with a bleed header. Use `py-0` |
