# Palettes: the brand colour schema as shader input

A shader never invents colour. Every stop comes from the brand primitives in `libs/ui/src/styles/tokens.css` (`--brand-*`, oklch with the hex in a comment) or is a deliberate tint or shade of one, written down as data.

## Brand primitives

| Token | Hex | Family | Shader role today |
|---|---|---|---|
| Bluefyn blue `--brand-bluefyn-blue` | `#0035A6` | Blue | `signal` silk mid. The only accent: focus, the CHECKING state |
| Light Blue `--brand-light-blue` | `#91CFFF` | Blue | Dawn stop 2 · `fyn` silk light · `signal` silk glint. Takes the accent's place on dark grounds |
| Fyn Blue `--brand-fyn-blue` | Light Blue | Blue | Legacy name, retuned to Light Blue |
| Deep Fyn `--brand-deep-fyn` | Bluefyn blue (Light Blue in dark) | Blue | Legacy name |
| Signal / Ember `--brand-signal` `--brand-ember` | Bluefyn blue (Light Blue in dark) | Blue | Legacy names: the CHECKING mark |
| Frost / Shell `--brand-frost` `--brand-shell` | pale blue tint | Blue | Legacy names: tinted grounds |
| Haze `--brand-haze` | light blue tint | Blue | Legacy name |
| Ink `--brand-ink` | `#1C1919` | Neutral | Text on Dawn in light mode (dark mode re-points it to `#EBEBEB` on the sky, `smoke.css`) |
| Carbon `--brand-carbon` | near `#1F1F1F` | Neutral | Dark glass tint · `graphite` silk deep |
| Graphite / Ink soft `--brand-ink-soft` | `#696969` | Neutral | none |
| Stone / Ink faint `--brand-ink-faint` | `#999999` | Neutral | `graphite` silk light |
| Mist / Rule `--brand-rule` | `#DCDCDC` | Neutral | `graphite` silk glint |
| Cloud / Paper `--brand-paper` | `#F5F5F5` | Neutral | Dawn stop 5 |
| Midnight / Night `--brand-night` | `#0F0F0F` | Neutral | none |
| Verify / Match `--brand-match` | `#00A83F` | Verdict | `verify` silk. Verdicts only, always beside their word |
| Alert / Off contract `--brand-off-contract` | `#E8170C` | Verdict | none. Never a decorative field: red reads as an error |

## Which family a surface gets

- **Dawn ramp (Light Blue → air → Paper)**: AI and agent surfaces (AI cost, agents, decks) and the Integrations tab heroes only. In the brand guide blue marks the CHECKING state and is the only accent, so the sky is blue to paper with no warm stops. Don't put it on a billing table header.
- **System silks (`SILK_PALETTES`)**: our own non-agent surfaces that need a hue: `fyn`, `signal`, `lilac` (the sky's lilac deepened), `verify`, `graphite`.
- **Partner palettes**: a provider or integration wears its own brand hue, stored next to its logo (`PROVIDER_SILK` in `apps/web/src/features/billing-integrations/provider-logo.tsx`, `AutomationAgent.silk` in `integrations/ai-agents/automation-content.ts`). To read a hue from a bundled logo, run canvas `getImageData` on the image inside the browser tab and bucket the pixels. A light logo tile takes the mark's colour, not the background.

## Existing palettes

**Dawn** (`glass/dawn-atmosphere.tsx`):
```ts
DAWN_ATMOSPHERE_STOPS = ['#6FA6F2', '#91CFFF', '#C6E5FF', '#E9F2FB', '#F5F5F5', '#DDE9F6'] // Light Blue deepened → Light Blue → its tint → air → Paper → blue mist
DAWN_ATMOSPHERE_LIGHT = '#FAFCFF' // wisps, the pointer gleam, smoke on coloured washes
DAWN_ATMOSPHERE_SMOKE = '#91CFFF' // smoke where the field is already near white, so it never disappears
DAWN_ATMOSPHERE_DARK_STOPS = ['#002C8A', '#0035A6', '#1447BD', '#1A4AB2', '#0A3DB0', '#00246F'] // dark mode, both looks: Bluefyn blue deepened → Bluefyn blue → two lifts → back down
DAWN_ATMOSPHERE_DARK_LIGHT = '#3060C4' // the dark sky's light and smoke; holds #EBEBEB at 4.5:1 at full smoke (atmospherePalette)
DAWN_ATMOSPHERE_DARK_MIST = ['#1F1F1F', '#3A3A3A'] // the dark sky's veil
DAWN_SKY_STILL = 'bg-[linear-gradient(120deg,#6FA6F2_0%,#91CFFF_22%,#C6E5FF_44%,#E9F2FB_62%,#F5F5F5_82%,#DDE9F6_100%)]'
```

**Silk** (`glass/silk.tsx`), `{ deep, mid, light, glint? }`:
```ts
fyn:      { deep: '#2556B8', mid: '#4A86DD', light: '#91CFFF', glint: '#D3ECFF' }
signal:   { deep: '#002C8A', mid: '#0035A6', light: '#4F7FD9', glint: '#91CFFF' }
lilac:    { deep: '#7A5FBF', mid: '#A98BDB', light: '#DDA6EC', glint: '#F1DDF7' }
verify:   { deep: '#25904A', mid: '#34C759', light: '#A6E9B6', glint: '#DDF7E3' }
graphite: { deep: '#1F1F1F', mid: '#3D3D3D', light: '#999999', glint: '#DCDCDC' }
```

## Rules

1. **Palettes are data.** Give each a named type (`SilkPalette`, `<Name>Palette`) and a catalogue `as const satisfies Record<string, <Name>Palette>`. A new look is a new entry, not a code path. Components take the palette as a prop.
2. **Hex literals in TS, each with a comment naming its token** (`// Fyn Blue`), because they feed GLSL uniforms. Convert once with a `hexToRgb` that returns `[r, g, b]` in 0–1 (in `dawn-atmosphere.tsx`. Promote it to a shared module when a second ground needs it). Don't read CSS variables at runtime: computed values come back as oklch and would make the picture depend on the theme scope. Don't hard-code colour inside GLSL: every colour is a uniform.
3. **The still picture uses the same stops** as the live field, in the same composition (Dawn: 120deg, cool upper-left to warm lower-right, at the GLSL band positions). It's a Tailwind arbitrary `bg-[linear-gradient(...)]` constant exported next to the stops, or a `@utility` in the material's CSS that reads the palette's custom properties (Silk).
4. **Silk never flips with the theme; Dawn does.** Silk is deep in both themes with white text. Dawn is bright in light mode with Ink text, and Bluefyn blue in dark mode (`DAWN_ATMOSPHERE_DARK_STOPS`, both looks) with light text: `smoke.css` re-points the ink tokens inside whatever holds a `dawn-sky`, so call sites keep `text-ink`. `atmospherePalette(look, theme)` picks the palette, and a theme change rebuilds the renderer. Any other new ground stays one picture in both themes unless someone asks otherwise.
5. **Contrast is a test, not a judgement.** Pin it in the ground's test file:
   - Ink-on-ground: every light stop ≥ 4.5:1 against Ink `#1C1919`, every dark stop and dark mist tone ≥ 4.5:1 against `#EBEBEB` (`dawn-atmosphere.test.tsx`).
   - White-on-ground: `deep` ≥ 4.5:1 against white, and luminance ordered `deep < mid < light` (`apps/web/src/features/billing-integrations/integration-data.test.ts`).
   ```ts
   const luminance = (hex: string) => {
     const channel = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
     const n = parseInt(hex.slice(1), 16);
     return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
   };
   const contrast = (a: string, b: string) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
   ```
6. **A three-tone silk from one brand hex**: `mid` = the brand hex. `light` and `glint` = that family's brand tints where they exist (Fyn Blue/Frost, Haze/Shell, Stone/Mist). Otherwise lighten toward white keeping the hue. `deep` = the hue darkened until white text clears 4.5:1. Keep the tones close enough that the tile reads as one colour under changing light; contrast comes from the grain, not the stops.
7. **A multi-stop field (Dawn-like)**: 4–6 stops ordered along one axis (cool to warm). A near-white stop in the middle makes the washes read as air rather than paint. Add a `light` colour for highlights and, if there is smoke or dye, a tint for where the field is already near white. Long pastel ramps band at 8 bits, so dither in the fragment shader (`col += (hash(gl_FragCoord.xy) - 0.5) * (2.0 / 255.0)`).
8. **Taste calls on record**: brighter, softer Atmosphere over darker or saturated. Smooth, low-contrast silk over watercolour or creased. Custom shader skies were rejected twice for the release decks in favour of `DawnSky`. When a brief says "new background", show the existing sky with a new palette first.
