// The stage every Bluefyn demo video shares: the title sting, the cards, the product window with its camera,
// the cursor and the captions. Part of the /blue:record-demo kit (the blue plugin: skills/blue-record-demo/kit).
// A demo copies this file as it is and writes its own demo.tsx, which calls mountDemo() with its scenes;
// script.mjs then drives the page through window.__video and records it.
//
// Brand surfaces follow the brand guide: paper with a fine grain, ink type, Geist 400 for every word, square
// corners and hairlines. Bluefyn blue is the accent; navy, light blue and night are plate grounds. Green and red
// only ever mean a verdict and always sit next to its word.
// Sizes are inline because Tailwind skips gitignored folders, so classes used only here would not exist.
import '@/lib/big-number-config';
import '@/styles/styles.css';

import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import * as ReactDOM from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { BluefynLogo, LogoMark, MarkLoader } from '@bluefyn/ui';

import { Toaster, TooltipProvider } from '@/components/ui';

import logoSvg from './brand/bluefyn-logo-ink.svg?raw';

// ── What a demo passes in, and what a script can show ───────────────────────────

/** One scene of the product: where it lives in the app, and the real component to render. */
export type DemoScene = { path: string; render: () => ReactNode };

export type DemoConfig = {
  /** The running head on every card, for example "Product update, November 2026". */
  head: string;
  scenes: Record<string, DemoScene>;
  /** Extra providers around the scenes. The router, query client, tooltips and toasts are already there. */
  wrap?: (children: ReactNode) => ReactNode;
};

/** A highlighted row on a plate. `red` and `green` are verdicts, so they need the verdict's word. */
export type PlateRecord = { cells: string[]; tone?: 'red' | 'green'; verdict?: string };
export type PlateGround = 'blue' | 'navy' | 'light' | 'night';
/** The right-hand graphic of a card: a poster panel of ledger digits with records set on it. */
export type Plate = { ground?: PlateGround; records: PlateRecord[] };

/** A record sheet: a title, label and value rows, and optionally a secret that collapses to its first characters. */
export type Sheet = { title: string; rows: Array<[label: string, value: string]>; secret?: { label: string; prefix: string; tail: string } };

/** What a layer of a stack card draws on its plane. */
export type Face =
  | { type: 'cells'; on: number[] }
  | { type: 'figure'; value: string; unit: string }
  | { type: 'text'; lines: string[] }
  | { type: 'lines'; accent?: number }
  | { type: 'bars'; label: string; tone?: 'red' | 'green' | 'blue'; count?: number };
export type Layer = { name: string; detail: string; face: Face };

export type Card =
  | { kind: 'blank' }
  /** The title sting, on plain paper. */
  | { kind: 'logo'; line?: string }
  | { kind: 'intro'; label: string; title: string; body: string; sheet?: Sheet }
  | { kind: 'section'; path: string; title: string; detail: string; plate?: Plate }
  /** Layers built bottom up, each with a label: a summary of what the feature adds up to. */
  | { kind: 'stack'; label: string; title: string; body: string; layers: Layer[] }
  | { kind: 'outro'; title: string; rows: Array<[name: string, where: string]> };

type Point = { x: number; y: number };
type Box = Point & { width: number; height: number };

type VideoControls = {
  scene: (scene: string) => void;
  card: (card: Card | null) => void;
  caption: (text: string | null) => void;
  focus: (box: Box | null, scale: number, pointer: Point) => Point;
  /** The API calls stubApi had no answer for, as "METHOD /path". */
  unanswered: () => string[];
};

declare global {
  interface Window {
    __video?: VideoControls;
  }
}

// ── A fake API for the real screens ─────────────────────────────────────────────

/**
 * The app client's API base (apps/web/src/api/client.ts), for a demo screen that calls `fetch` itself, as
 * examples/hello does. A real screen goes through the client, which adds it. Trailing slashes are dropped,
 * so `${API_BASE}/notes` has one slash whatever the variable ends with.
 */
export const API_BASE: string = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

export type ApiCall = { method: string; path: string; url: URL; body: Record<string, unknown>; json: (data: unknown, status?: number) => Response };

/**
 * Answers the app's API requests from fixtures, so the real components, queries and mutations run with no
 * backend. Return a Response for a call the demo uses; return nothing and the request stays pending, which
 * shows the screen's loading state instead of an error.
 */
// A call with no answer never reaches the network, so no browser tool shows it. The recorder prints this list.
const unanswered = new Set<string>();

export function stubApi(handle: (call: ApiCall) => Response | undefined | Promise<Response | undefined>) {
  const realFetch = window.fetch.bind(window);
  // apps/web/.env normally sets the base. Without it the app client calls the page's own origin with no
  // prefix, so every fetch to that origin counts as an API call. Either way the call is answered here and
  // never reaches a real backend.
  const base = new URL(API_BASE || '/', window.location.href);
  const prefix = base.pathname.replace(/\/$/, '');

  window.fetch = async (input, init) => {
    const request = input instanceof Request ? input : null;
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, window.location.href);

    if (url.origin !== base.origin || !url.pathname.startsWith(`${prefix}/`)) return realFetch(input, init);

    const raw = init?.body ?? (request ? await request.clone().text() : undefined);
    let body: Record<string, unknown> = {};

    // A body that isn't JSON (a file upload, say) reaches the handler as an empty object.
    try {
      if (typeof raw === 'string' && raw) body = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      body = {};
    }

    const call: ApiCall = {
      method: (init?.method ?? request?.method ?? 'GET').toUpperCase(),
      // The app client joins base and path as they are, so a base ending in a slash sends `//path`.
      path: url.pathname.slice(prefix.length).replace(/^\/+/, '/'),
      url,
      body,
      json: (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } }),
    };

    // A short wait, so loading states show for a moment as they do against a real server.
    await new Promise((resolve) => setTimeout(resolve, 250));

    const response = await handle(call);

    if (response) return response;

    unanswered.add(`${call.method} ${call.path}`);

    return new Promise<Response>(() => undefined);
  };
}

// ── Brand ──────────────────────────────────────────────────────────────────────

// The brand guide's colours, read from the app's own tokens (libs/ui/src/styles/tokens.css), so the frame
// around the product window follows the product. Navy and the ink for night grounds have no token.
const BF = {
  ink: 'var(--brand-ink)',
  inkSoft: 'var(--brand-ink-soft)',
  inkFaint: 'var(--brand-ink-faint)',
  rule: 'var(--brand-rule)',
  paper: 'var(--brand-paper)',
  blue: 'var(--brand-bluefyn-blue)',
  navy: '#00386d',
  lightBlue: 'var(--brand-light-blue)',
  night: 'var(--brand-night)',
  nightInk: '#ebebeb',
  match: 'var(--brand-match)',
  offContract: 'var(--brand-off-contract)',
} as const;

/** A colour at part strength, for the digits behind a plate's records. */
const faint = (color: string, percent: number) => `color-mix(in srgb, ${color} ${percent}%, transparent)`;

const ASSETS = `${new URL(import.meta.url).pathname.replace(/\/[^/]*$/, '')}/brand`;
const PAPER = { background: `${BF.paper} url(${ASSETS}/grain-light.png) 0 0 / 144px 144px` } as const;
const GEIST = { fontFamily: '"Geist", Arial, sans-serif', fontWeight: 400 } as const;
const DATA = { fontFamily: 'Arial, Helvetica, sans-serif', fontKerning: 'none', fontVariantNumeric: 'tabular-nums' } as const;
const DISPLAY = { ...GEIST, fontSize: 72, lineHeight: 1.02, letterSpacing: '-0.04em', color: BF.ink, textWrap: 'balance' } as const;
const BODY = { ...GEIST, fontSize: 27, lineHeight: 1.34, letterSpacing: '-0.01em', color: BF.ink, textWrap: 'pretty' } as const;
const LABEL = { ...GEIST, fontSize: 20, lineHeight: 1.2, color: BF.blue } as const;
const QUIET = { ...GEIST, fontSize: 15, lineHeight: 1.25, color: BF.inkSoft } as const;
const EDGE = 56;
const VIEWPORT = { width: 1280, height: 720 };

// Motion: one family of curves. OUT lands things, IN_OUT moves things that stay on screen, IN sends things away.
const OUT = 'cubic-bezier(0.16, 0.84, 0.24, 1)';
const IN_OUT = 'cubic-bezier(0.6, 0, 0.2, 1)';
const IN = 'cubic-bezier(0.5, 0, 0.9, 0.4)';

const at = (delay: number, duration: number, easing: string = OUT) => ({ delay, duration, easing, fill: 'both' as const });

/** Plays keyframe animations when the component mounts and cancels them when it unmounts. */
function useChoreography(play: () => Array<Animation | undefined | null>) {
  useEffect(() => {
    const running = play();

    return () => running.forEach((animation) => animation?.cancel());
  }, []);
}

// The title sting moves the symbol and the wordmark apart, so it needs their paths. They come from the brand
// asset: the first four are the symbol, the rest the wordmark. Still marks use BluefynLogo and LogoMark.
const LOGO = { width: 503.579, height: 113.196, symbol: 116.379 } as const;
const LOGO_PATHS = [...logoSvg.matchAll(/ d="([^"]+)"/g)].map((match) => match[1]);
const SYMBOL_PATHS = LOGO_PATHS.slice(0, 4);
const WORDMARK_PATHS = LOGO_PATHS.slice(4);
/** The symbol centred in a square, the box the platform's loader draws it in. */
const SYMBOL_SQUARE = `0 ${-(LOGO.symbol - LOGO.height) / 2} ${LOGO.symbol} ${LOGO.symbol}`;

/** A headline that arrives word by word, each word rising out of its own line. */
function Rise({ text, delay = 0 }: { text: string; delay?: number }) {
  const words = useRef<Array<HTMLSpanElement | null>>([]);

  useChoreography(() => words.current.map((word, i) => word?.animate([{ transform: 'translateY(112%)' }, { transform: 'none' }], at(delay + i * 46, 860))));

  return (
    <>
      {text.split(' ').map((word, i) => (
        <Fragment key={`${word}-${i}`}>
          <span style={{ display: 'inline-block', overflow: 'hidden', verticalAlign: 'top', padding: '0.06em 0 0.18em', margin: '-0.06em 0 -0.18em' }}>
            <span
              ref={(node) => {
                words.current[i] = node;
              }}
              style={{ display: 'inline-block', transform: 'translateY(112%)' }}
            >
              {word}
            </span>
          </span>{' '}
        </Fragment>
      ))}
    </>
  );
}

/** Fades its children in while they settle a few pixels into place. */
function Settle({ delay = 0, children, style }: { delay?: number; children: ReactNode; style?: CSSProperties }) {
  const node = useRef<HTMLDivElement>(null);

  useChoreography(() => [
    node.current?.animate(
      [
        { opacity: 0, transform: 'translateY(12px)' },
        { opacity: 1, transform: 'none' },
      ],
      at(delay, 760),
    ),
  ]);

  return (
    <div ref={node} style={{ opacity: 0, ...style }}>
      {children}
    </div>
  );
}

// ── The title sting ─────────────────────────────────────────────────────────────
// On plain paper, with nothing moving behind it. Opens on the platform's page loader, large: the symbol's blades
// run ledger text with findings flashing red and green. The text settles into the solid symbol, which shrinks
// to logo size, then glides left while the wordmark slides out of it to the right, ending on the centred lockup.

const STING = { height: 100, grow: 2.3, settle: 2300, open: 3250 } as const;

function BrandSting({ line, delay }: { line?: string; delay: number }) {
  const u = STING.height / LOGO.height;
  const lockup = LOGO.width * u;
  const symbol = LOGO.symbol * u;
  const squareTop = -((LOGO.symbol - LOGO.height) / 2) * u;
  const big = symbol * STING.grow;
  const centred = (lockup - symbol) / 2;
  const tucked = lockup - symbol;

  const mover = useRef<HTMLDivElement>(null);
  const scaler = useRef<HTMLDivElement>(null);
  const ledger = useRef<HTMLDivElement>(null);
  const blades = useRef<Array<SVGPathElement | null>>([]);
  const wordmark = useRef<SVGSVGElement>(null);
  const caption = useRef<HTMLParagraphElement>(null);

  useChoreography(() => [
    scaler.current?.animate(
      [
        { transform: 'scale(0.84)', opacity: 0 },
        { transform: 'scale(1)', opacity: 1 },
      ],
      at(delay, 1500),
    ),
    // Forwards only: filling backwards would hold scale(1) from the start and hide the entry's scale.
    scaler.current?.animate([{ transform: 'scale(1)' }, { transform: `scale(${1 / STING.grow})` }], { ...at(delay + STING.settle, 1000, IN_OUT), fill: 'forwards' }),
    ...blades.current.map((blade, i) => blade?.animate([{ opacity: 0 }, { opacity: 1 }], at(delay + STING.settle + 60 + i * 110, 460, 'ease-out'))),
    ledger.current?.animate([{ opacity: 1 }, { opacity: 0 }], at(delay + STING.settle + 560, 440, 'ease-in')),
    mover.current?.animate([{ transform: `translateX(${centred}px)` }, { transform: 'none' }], at(delay + STING.open, 1350, IN_OUT)),
    wordmark.current?.animate([{ transform: `translateX(${-tucked}px)` }, { transform: 'none' }], at(delay + STING.open + 50, 1400, IN_OUT)),
    caption.current?.animate(
      [
        { opacity: 0, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'none' },
      ],
      at(delay + STING.open + 1000, 760),
    ),
  ]);

  return (
    <div className="absolute inset-0">
      <div ref={mover} className="absolute" style={{ left: (VIEWPORT.width - lockup) / 2, top: (VIEWPORT.height - STING.height) / 2, width: lockup, height: STING.height }}>
        <div className="absolute" style={{ left: 0, top: squareTop, width: symbol, height: symbol }}>
          <div ref={scaler} className="absolute" style={{ left: (symbol - big) / 2, top: (symbol - big) / 2, width: big, height: big, transformOrigin: '50% 50%', opacity: 0 }}>
            <div ref={ledger} className="absolute inset-0" style={{ color: BF.ink }}>
              <MarkLoader variant="ledger" aria-hidden style={{ width: big, height: big, display: 'block' }} />
            </div>
            <svg viewBox={SYMBOL_SQUARE} className="absolute inset-0" style={{ width: big, height: big, overflow: 'visible' }} aria-hidden>
              {SYMBOL_PATHS.map((d, i) => (
                <path
                  key={d}
                  ref={(path) => {
                    blades.current[i] = path;
                  }}
                  d={d}
                  style={{ fill: BF.ink, opacity: 0 }}
                />
              ))}
            </svg>
          </div>
        </div>
        {/* The wordmark waits behind the symbol's right edge and slides out from it. */}
        <div className="absolute overflow-hidden" style={{ left: symbol, top: 0, width: tucked, height: STING.height }}>
          <svg ref={wordmark} viewBox={`0 0 ${LOGO.width} ${LOGO.height}`} className="absolute" style={{ left: -symbol, top: 0, width: lockup, height: STING.height, transform: `translateX(${-tucked}px)` }} aria-hidden>
            {WORDMARK_PATHS.map((d) => (
              <path key={d} d={d} style={{ fill: BF.ink }} />
            ))}
          </svg>
        </div>
      </div>
      {line ? (
        <p ref={caption} className="absolute text-center" style={{ ...QUIET, fontSize: 18, left: 0, right: 0, top: VIEWPORT.height / 2 + STING.height / 2 + 46, opacity: 0 }}>
          {line}
        </p>
      ) : null}
    </div>
  );
}

// ── Plates: the right-hand graphic on a card ────────────────────────────────────
// A poster panel in a brand ground, filled with the digit field (rows of ledger tokens and ten-digit runs),
// drifting slowly. The card's records sit on it; a band wipes across each one.

const PANEL = { left: 700, top: 100, width: VIEWPORT.width - EDGE - 700, height: 540 };
const ROW_H = 30;
const FIELD_TOKENS = ['TX-001', 'CT-001:4.2', 'FEE USD 28.00', 'RATE 35 BPS', 'INV 2214', 'PAYOUT', 'SEP 03', 'USD 7.00', 'CHECKING', 'FX 1.0842', 'CLAUSE 4.2', 'BATCH 1284', 'SCHEME FEE', 'GBP 412.60'];

const GROUNDS: Record<PlateGround, { ground: string; digits: string; ink: string; band: string; bandInk: string }> = {
  blue: { ground: BF.blue, digits: faint(BF.lightBlue, 40), ink: '#fff', band: '#fff', bandInk: BF.blue },
  navy: { ground: BF.navy, digits: faint(BF.lightBlue, 34), ink: '#fff', band: BF.lightBlue, bandInk: BF.navy },
  light: { ground: BF.lightBlue, digits: faint(BF.blue, 36), ink: BF.navy, band: BF.blue, bandInk: '#fff' },
  night: { ground: BF.night, digits: faint(BF.nightInk, 22), ink: BF.nightInk, band: BF.lightBlue, bandInk: BF.night },
};

/** One row of the digit field: tokens and ten-digit runs, the same for a given row. */
function fieldRow(row: number) {
  let state = 9301 + row * 7919;

  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;

    return state / 4294967296;
  };

  const parts: string[] = [];

  while (parts.join('   ').length < 80) parts.push(next() < 0.45 ? FIELD_TOKENS[Math.floor(next() * FIELD_TOKENS.length)] : String(Math.floor(next() * 1e10)).padStart(10, '0'));

  return parts.join('   ');
}

function RecordRow({ record, ground, delay }: { record: PlateRecord; ground: PlateGround; delay: number }) {
  const band = useRef<HTMLDivElement>(null);
  const tones = GROUNDS[ground];
  const fill = record.tone === 'red' ? BF.offContract : record.tone === 'green' ? BF.match : tones.band;
  const ink = record.tone === 'red' || record.tone === 'green' ? '#fff' : tones.bandInk;

  useChoreography(() => [band.current?.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)' }], at(delay, 620, IN_OUT))]);

  const cells = (withVerdict: boolean) => (
    <div className="flex h-full items-center" style={{ gap: 16, padding: '0 16px' }}>
      {record.cells.map((cell, i) => (
        <span key={`${i}-${cell}`} style={i === 0 ? { width: 132, flexShrink: 0 } : undefined}>
          {cell}
        </span>
      ))}
      {withVerdict && record.verdict ? <span style={{ marginLeft: 'auto' }}>{record.verdict}</span> : null}
    </div>
  );

  return (
    <div className="relative" style={{ ...DATA, height: ROW_H, fontSize: 15, whiteSpace: 'nowrap', color: tones.ink }}>
      {cells(false)}
      <div ref={band} className="absolute inset-0" style={{ background: fill, color: ink, clipPath: 'inset(0 100% 0 0)' }}>
        {cells(true)}
      </div>
    </div>
  );
}

function PlatePanel({ plate, delay }: { plate: Plate; delay: number }) {
  const panel = useRef<HTMLDivElement>(null);
  const drift = useRef<HTMLDivElement>(null);
  const ground = plate.ground ?? 'blue';
  const rows = Math.ceil(PANEL.height / ROW_H) + 3;
  const first = Math.floor((rows - 3 - plate.records.length) / 2) + 1;

  useChoreography(() => [
    panel.current?.animate([{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], at(delay, 950)),
    drift.current?.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-ROW_H * 1.6}px)` }], { delay, duration: 8000, easing: 'linear', fill: 'both' }),
  ]);

  return (
    <div ref={panel} className="absolute overflow-hidden" style={{ ...PANEL, background: GROUNDS[ground].ground, clipPath: 'inset(100% 0 0 0)' }} aria-hidden>
      <div ref={drift}>
        {Array.from({ length: rows }, (_, row) => {
          const record = plate.records[row - first];

          return record ? (
            <RecordRow key={row} record={record} ground={ground} delay={delay + 1000 + (row - first) * 170} />
          ) : (
            <div key={row} style={{ ...DATA, height: ROW_H, lineHeight: `${ROW_H}px`, fontSize: 14, letterSpacing: '0.02em', padding: '0 16px', color: GROUNDS[ground].digits, whiteSpace: 'nowrap' }}>
              {fieldRow(row)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** A quiet panel for a card with no plate: paper in a hairline frame, with the symbol in ink. Nothing in it moves. */
function MarkPanel({ delay }: { delay: number }) {
  return (
    <Settle delay={delay} style={{ position: 'absolute', ...PANEL, background: '#fafafa', border: `1px solid ${BF.rule}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <LogoMark size={146} className="fill-ink" />
    </Settle>
  );
}

/** A record sheet: label and value rows under a title. A secret shows in full, then folds away to its first characters. */
function SheetGraphic({ sheet, delay }: { sheet: Sheet; delay: number }) {
  const tail = useRef<HTMLSpanElement>(null);
  const dots = useRef<HTMLSpanElement>(null);

  useChoreography(() => [
    tail.current?.animate(
      [
        { maxWidth: `${tail.current.scrollWidth}px`, opacity: 1 },
        { maxWidth: '0px', opacity: 0 },
      ],
      at(delay + 2600, 1100, IN_OUT),
    ),
    dots.current?.animate([{ opacity: 0 }, { opacity: 1 }], at(delay + 3400, 500, 'ease')),
  ]);

  const row = { display: 'grid', gridTemplateColumns: '140px 1fr', alignItems: 'baseline', padding: '15px 0', borderTop: `1px solid ${BF.rule}` } as const;
  const value = { ...DATA, fontSize: 21, color: BF.ink } as const;

  return (
    <Settle delay={delay} style={{ borderBottom: `1px solid ${BF.rule}` }}>
      <p style={{ ...GEIST, fontSize: 34, letterSpacing: '-0.025em', color: BF.ink, paddingBottom: 18 }}>{sheet.title}</p>
      {sheet.rows.map(([label, text]) => (
        <div key={label} style={row}>
          <span style={LABEL}>{label}</span>
          <span style={value}>{text}</span>
        </div>
      ))}
      {sheet.secret ? (
        <div style={{ padding: '15px 0 18px', borderTop: `1px solid ${BF.rule}` }}>
          <span style={LABEL}>{sheet.secret.label}</span>
          <div style={{ ...value, marginTop: 12, whiteSpace: 'nowrap', display: 'flex', alignItems: 'baseline' }}>
            <span>{sheet.secret.prefix}</span>
            <span ref={tail} style={{ display: 'inline-block', overflow: 'hidden' }}>
              {sheet.secret.tail}
            </span>
            <span ref={dots} style={{ opacity: 0 }}>
              ••••••
            </span>
          </div>
        </div>
      ) : null}
    </Settle>
  );
}

// ── The stack: layers built bottom up ───────────────────────────────────────────
// The brand's "Assembly" figure: stacked isometric planes, each one a layer, landing in order with its label.

const STACK = { cx: 790, middle: 372, side: 206, tiltX: 58, step: 600 } as const;

function PlaneFace({ face }: { face: Face }) {
  // Content sits at the front corner (local bottom left): the strip a plane above leaves in view.
  const pad = { position: 'absolute', inset: 22, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' } as const;

  if (face.type === 'cells') {
    const on = new Set(face.on);

    return (
      <div style={{ position: 'absolute', inset: 22, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} style={{ background: on.has(i) ? BF.blue : 'transparent', border: `1px solid ${on.has(i) ? BF.blue : BF.rule}` }} />
        ))}
      </div>
    );
  }

  if (face.type === 'figure') {
    return (
      <div style={{ ...pad, ...DATA, color: BF.ink }}>
        <span style={{ fontSize: 92, lineHeight: 0.9, letterSpacing: '-0.04em' }}>{face.value}</span>
        <span style={{ fontSize: 18, marginTop: 10 }}>{face.unit}</span>
      </div>
    );
  }

  if (face.type === 'text') {
    return (
      <div style={{ ...pad, ...DATA, gap: 10, fontSize: 22, color: BF.ink }}>
        {face.lines.map((line, i) => (
          <span key={line} style={i ? { letterSpacing: '0.12em', color: BF.inkFaint } : undefined}>
            {line}
          </span>
        ))}
      </div>
    );
  }

  if (face.type === 'lines') {
    return (
      <div style={{ ...pad, gap: 14 }}>
        {[0.9, 0.62, 0.78, 0.5, 0.7].map((width, i) => (
          <div key={width} style={{ height: 10, width: `${width * 100}%`, background: i === (face.accent ?? 1) ? BF.blue : BF.rule }} />
        ))}
      </div>
    );
  }

  const fill = face.tone === 'green' ? BF.match : face.tone === 'blue' ? BF.blue : BF.offContract;

  return (
    <div style={{ ...pad, gap: 12 }}>
      {Array.from({ length: face.count ?? 4 }, (_, i) => (
        <div key={i} style={{ ...DATA, height: 30, background: fill, color: '#fff', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', paddingRight: 8 }}>
          {face.label}
        </div>
      ))}
    </div>
  );
}

function StackGraphic({ layers, delay }: { layers: Layer[]; delay: number }) {
  const planes = useRef<Array<HTMLDivElement | null>>([]);
  const labels = useRef<Array<HTMLDivElement | null>>([]);
  const half = STACK.side / 2;
  const reach = half * Math.SQRT2; // the diamond's half width on screen
  const rise = Math.sin((STACK.tiltX * Math.PI) / 180); // how far up one unit of height moves a plane
  const gap = Math.min(74, 300 / Math.max(1, layers.length - 1));
  const cy = STACK.middle + ((layers.length - 1) * gap * rise) / 2;

  useChoreography(() =>
    layers.flatMap((_, i) => {
      const z = i * gap;
      const start = delay + 500 + i * STACK.step;

      return [
        planes.current[i]?.animate(
          [
            { transform: `translateZ(${z + 170}px)`, opacity: 0 },
            { transform: `translateZ(${z}px)`, opacity: 1 },
          ],
          at(start, 820),
        ),
        labels.current[i]?.animate(
          [
            { opacity: 0, transform: 'translate(-12px, -50%)' },
            { opacity: 1, transform: 'translate(0, -50%)' },
          ],
          at(start + 280, 620),
        ),
      ];
    }),
  );

  return (
    <div className="absolute inset-0" aria-hidden>
      <div className="absolute" style={{ left: STACK.cx, top: cy, width: 0, height: 0, transformStyle: 'preserve-3d', transform: `rotateX(${STACK.tiltX}deg) rotateZ(-45deg)` }}>
        {layers.map((layer, i) => (
          <div
            key={layer.name}
            ref={(plane) => {
              planes.current[i] = plane;
            }}
            className="absolute"
            style={{ left: -half, top: -half, width: STACK.side, height: STACK.side, background: '#fafafa', border: `1.5px solid ${BF.ink}`, transform: `translateZ(${i * gap}px)`, opacity: 0 }}
          >
            <PlaneFace face={layer.face} />
          </div>
        ))}
      </div>
      {layers.map((layer, i) => (
        <div
          key={layer.name}
          ref={(label) => {
            labels.current[i] = label;
          }}
          className="absolute flex items-center"
          style={{ left: STACK.cx + reach + 8, top: cy - i * gap * rise, transform: 'translate(0, -50%)', opacity: 0 }}
        >
          <span style={{ width: 26, height: 1, background: BF.ink, marginRight: 14 }} />
          <span>
            <span style={{ ...GEIST, display: 'block', fontSize: 21, lineHeight: 1.15, color: BF.ink }}>{layer.name}</span>
            <span style={{ ...QUIET, display: 'block', marginTop: 3 }}>{layer.detail}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

// ── Cards ───────────────────────────────────────────────────────────────────────

/** The text column every card shares: a label, the headline rising in word by word, then what follows it. */
function TextColumn({ width = 600, label, title, delay, after, gap, children }: { width?: number; label?: string; title: string; delay: number; after: number; gap: number; children: ReactNode }) {
  return (
    <div className="absolute" style={{ left: EDGE, top: 72, bottom: 72, width, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      {label ? (
        <Settle delay={delay} style={{ marginBottom: 20 }}>
          <p style={LABEL}>{label}</p>
        </Settle>
      ) : null}
      <h2 style={DISPLAY}>
        <Rise text={title} delay={delay + 90} />
      </h2>
      <Settle delay={delay + after} style={{ marginTop: gap }}>
        {children}
      </Settle>
    </div>
  );
}

/** One card's page. Text sits in a left column, centred on the frame's height; the graphic owns the right. */
function CardBody({ card, delay = 0, leaving = false }: { card: Card; delay?: number; leaving?: boolean }) {
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!leaving) return undefined;

    const exit = body.current?.animate(
      [
        { opacity: 1, transform: 'none' },
        { opacity: 0, transform: 'translateX(-22px)' },
      ],
      { duration: 340, easing: IN, fill: 'both' },
    );

    return () => exit?.cancel();
  }, [leaving]);

  if (card.kind === 'blank') return null;

  let page;

  if (card.kind === 'logo') {
    page = <BrandSting line={card.line} delay={delay} />;
  } else if (card.kind === 'intro') {
    page = (
      <>
        <TextColumn label={card.label} title={card.title} delay={delay} after={520} gap={30}>
          <p style={{ ...BODY, maxWidth: '26ch' }}>{card.body}</p>
        </TextColumn>
        {card.sheet ? (
          <div className="absolute" style={{ left: 712, right: EDGE, top: 200 }}>
            <SheetGraphic sheet={card.sheet} delay={delay + 300} />
          </div>
        ) : (
          <MarkPanel delay={delay + 200} />
        )}
      </>
    );
  } else if (card.kind === 'section') {
    page = (
      <>
        <TextColumn label={card.path} title={card.title} delay={delay} after={420} gap={24}>
          <p style={{ ...BODY, maxWidth: '24ch', textWrap: 'balance' }}>{card.detail}</p>
        </TextColumn>
        {card.plate ? <PlatePanel plate={card.plate} delay={delay + 150} /> : <MarkPanel delay={delay + 150} />}
      </>
    );
  } else if (card.kind === 'stack') {
    page = (
      <>
        <TextColumn width={500} label={card.label} title={card.title} delay={delay} after={520} gap={26}>
          <p style={BODY}>{card.body}</p>
        </TextColumn>
        <StackGraphic layers={card.layers} delay={delay} />
      </>
    );
  } else {
    page = (
      <>
        <TextColumn width={616} title={card.title} delay={delay} after={420} gap={40}>
          <div style={{ borderBottom: `1px solid ${BF.rule}` }}>
            {card.rows.map(([name, where], i) => (
              <Settle key={name} delay={delay + 420 + i * 90}>
                <div style={{ ...BODY, fontSize: 20, display: 'grid', gridTemplateColumns: '230px 1fr', padding: '14px 0', borderTop: `1px solid ${BF.rule}` }}>
                  <span>{name}</span>
                  <span style={{ color: BF.inkSoft }}>{where}</span>
                </div>
              </Settle>
            ))}
          </div>
        </TextColumn>
        <MarkPanel delay={delay + 200} />
      </>
    );
  }

  return (
    <div ref={body} className="absolute inset-0">
      {page}
    </div>
  );
}

/** The running head, as on a brand book page: the logo small in the corner, where the screen lives on the right. */
function RunningHead({ right }: { right: string }) {
  return (
    <div className="absolute flex items-center justify-between" style={{ left: EDGE, right: EDGE, top: 22, height: 24 }}>
      <BluefynLogo height={18} className="fill-ink" />
      <span style={QUIET}>{right}</span>
    </div>
  );
}

/** A card on screen: `delay` holds its entrance back while the card before it leaves. */
type Shown = { id: number; card: Card; delay: number };

/**
 * The paper cards. A new card cross-fades with the one before it: the old page slides out as the new one's
 * type rises in. With no card the layer fades away and shows the product window.
 */
function PaperLayer({ card, head }: { card: Card | null; head: string }) {
  const [current, setCurrent] = useState<Shown | null>(null);
  const [leaving, setLeaving] = useState<Shown | null>(null);
  const before = useRef<Card | null>(null);
  const count = useRef(0);

  useEffect(() => {
    const previous = before.current;

    before.current = card;

    if (!card) return;

    // A card that follows another waits for its exit; one that follows the product window, for the layer's fade in.
    const follows = Boolean(previous && previous.kind !== 'blank');

    count.current += 1;
    setLeaving(follows ? current : null);
    setCurrent({ id: count.current, card, delay: follows ? 260 : 140 });
  }, [card]);

  // The leaving card unmounts once its exit has played, whatever the script shows next.
  useEffect(() => {
    if (!leaving) return undefined;

    const timer = window.setTimeout(() => setLeaving(null), 400);

    return () => window.clearTimeout(timer);
  }, [leaving]);

  return (
    <div className="pointer-events-none fixed inset-0" style={{ ...PAPER, zIndex: 10000, opacity: card ? 1 : 0, transition: `opacity 560ms ${IN_OUT}` }} aria-hidden={!card}>
      {/* The title sting stands alone, so the running head fades away under it. */}
      <div style={{ opacity: current && current.card.kind !== 'blank' && current.card.kind !== 'logo' ? 1 : 0, transition: `opacity 420ms ${IN_OUT}` }}>
        <RunningHead right={head} />
      </div>
      {/* One list keyed by id: the card that leaves keeps its instance, so it exits as it was drawn. */}
      {[leaving, current].map((shown) => (shown ? <CardBody key={shown.id} card={shown.card} delay={shown.delay} leaving={shown === leaving} /> : null))}
    </div>
  );
}

// ── Product window and camera ───────────────────────────────────────────────────
// body itself is the product window. Dialogs, toasts and popovers portal into body, so they centre in the
// window and zoom with it (a transformed body is their containing block). The brand surfaces live in a layer
// outside body, so the camera never moves them; a paper mat with a hole covers whatever a zoom pushes out.

const WINDOW = { left: EDGE, top: 60, width: VIEWPORT.width - 2 * EDGE, height: VIEWPORT.height - 60 - 68 };
const CAMERA_MS = 1100;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
let camera = { s: 1, tx: 0, ty: 0 };

/**
 * Zooms the window onto a box given in screen pixels, up to `scale`, keeping the window covered; null zooms
 * back out. Returns where the screen point `pointer` lands, so the cursor can travel with the content.
 */
function focusCamera(box: Box | null, scale: number, pointer: Point) {
  const toLocal = (x: number, y: number) => ({ x: (x - WINDOW.left - camera.tx) / camera.s, y: (y - WINDOW.top - camera.ty) / camera.s });
  let next = { s: 1, tx: 0, ty: 0 };

  if (box) {
    const a = toLocal(box.x, box.y);
    const b = toLocal(box.x + box.width, box.y + box.height);
    const s = clamp(Math.min(scale, (WINDOW.width * 0.92) / (b.x - a.x), (WINDOW.height * 0.86) / (b.y - a.y)), 1, scale);
    const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };

    next = {
      s,
      tx: clamp(WINDOW.width / 2 - s * center.x, WINDOW.width * (1 - s), 0),
      ty: clamp(WINDOW.height / 2 - s * center.y, WINDOW.height * (1 - s), 0),
    };
  }

  const held = toLocal(pointer.x, pointer.y);
  const landed = { x: WINDOW.left + next.tx + next.s * held.x, y: WINDOW.top + next.ty + next.s * held.y };

  camera = next;
  document.body.style.transform = `translate(${next.tx}px, ${next.ty}px) scale(${next.s})`;
  window.dispatchEvent(new CustomEvent<Point>('video-camera', { detail: landed }));

  return landed;
}

/** Turns body into the product window, and returns the layer the brand surfaces render into. */
function buildWindow() {
  const style = document.createElement('style');

  // The second selector beats react-remove-scroll's body[data-scroll-locked] { position: relative !important }.
  style.textContent = `
html { overflow: hidden !important; background: ${BF.paper} !important; }
html body, html body[data-scroll-locked] {
  position: fixed !important; left: ${WINDOW.left}px !important; top: ${WINDOW.top}px !important;
  width: ${WINDOW.width}px !important; height: ${WINDOW.height}px !important;
  margin: 0 !important; padding: 0 !important; overflow: hidden !important;
  transform-origin: 0 0; transition: transform ${CAMERA_MS}ms ${IN_OUT};
}
#root { height: 100%; }
`;
  document.head.appendChild(style);
  document.body.style.transform = 'translate(0px, 0px) scale(1)';

  const layer = document.createElement('div');

  document.documentElement.appendChild(layer);

  return layer;
}

// ── Captions, cursor and the mat around the window ──────────────────────────────

/** A figure caption, as in the brand book: plain blue text on the frame's left edge. */
function CaptionBar({ text }: { text: string | null }) {
  const line = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const enter = line.current?.animate(
      [
        { opacity: 0, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 420, easing: OUT, fill: 'both' },
    );

    return () => enter?.cancel();
  }, [text]);

  if (!text) return null;

  return (
    <p ref={line} className="pointer-events-none fixed" style={{ ...LABEL, fontSize: 26, lineHeight: 1.25, left: EDGE, right: EDGE, bottom: 18, zIndex: 10001 }}>
      {text}
    </p>
  );
}

function Cursor() {
  const pointer = useRef<HTMLDivElement>(null);
  const ripple = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const move = (event: MouseEvent) => {
      if (!pointer.current) return;

      pointer.current.style.transition = 'none';
      pointer.current.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`;
      pointer.current.style.opacity = '1';
    };

    // A zoom carries the cursor with the content under it, on the camera's own curve.
    const follow = (event: Event) => {
      if (!pointer.current) return;

      const { x, y } = (event as CustomEvent<Point>).detail;

      pointer.current.style.transition = `transform ${CAMERA_MS}ms ${IN_OUT}`;
      pointer.current.style.transform = `translate(${x}px, ${y}px)`;
    };

    const press = () => {
      ripple.current?.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.3)', opacity: 0.45 },
          { transform: 'translate(-50%, -50%) scale(1.5)', opacity: 0 },
        ],
        { duration: 480, easing: OUT },
      );
    };

    window.addEventListener('mousemove', move, true);
    window.addEventListener('mousedown', press, true);
    window.addEventListener('video-camera', follow);

    return () => {
      window.removeEventListener('mousemove', move, true);
      window.removeEventListener('mousedown', press, true);
      window.removeEventListener('video-camera', follow);
    };
  }, []);

  return (
    <div ref={pointer} className="pointer-events-none fixed left-0 top-0" style={{ zIndex: 9999, opacity: 0, transform: 'translate(-100px, -100px)' }}>
      <div ref={ripple} className="absolute left-0 top-0 rounded-full" style={{ width: 44, height: 44, background: BF.blue, opacity: 0, transform: 'translate(-50%, -50%)' }} />
      <svg width="24" height="24" viewBox="0 0 24 24" className="absolute" style={{ left: -3, top: -2 }} aria-hidden>
        <path d="M4 2.5v17l4.6-4.3 3.2 6.8 2.9-1.3-3.2-6.7h6.4z" style={{ fill: BF.ink }} stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

/** The page around the window: paper with a hole cut for it, the window's hairline, and the running head. */
function Mat({ path }: { path: string }) {
  const { left, top, width, height } = WINDOW;
  const right = left + width;
  const bottom = top + height;
  const hole = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${left}px ${top}px, ${left}px ${bottom}px, ${right}px ${bottom}px, ${right}px ${top}px, ${left}px ${top}px)`;

  return (
    <div className="pointer-events-none fixed inset-0" style={{ zIndex: 9000 }}>
      <div className="absolute inset-0" style={{ ...PAPER, clipPath: hole }} />
      <div className="absolute" style={{ left: left - 1, top: top - 1, width: width + 2, height: height + 2, border: `1px solid ${BF.rule}` }} />
      <RunningHead right={path} />
    </div>
  );
}

// ── The stage ───────────────────────────────────────────────────────────────────

function Stage({ config, brandLayer }: { config: DemoConfig; brandLayer: HTMLElement }) {
  const [scene, setScene] = useState(Object.keys(config.scenes)[0]);
  const [card, setCard] = useState<Card | null>({ kind: 'blank' });
  const [caption, setCaption] = useState<string | null>(null);

  useEffect(() => {
    window.__video = { scene: setScene, card: setCard, caption: setCaption, focus: focusCamera, unanswered: () => [...unanswered] };
  }, []);

  const active = config.scenes[scene];

  return (
    <div className="h-full overflow-y-auto bg-background text-foreground">
      <div style={{ padding: 24 }}>
        <Fragment key={scene}>{active?.render()}</Fragment>
      </div>
      {/* Outside body, so the camera and the dialog overlay never touch the brand surfaces. */}
      {createPortal(
        <>
          <Mat path={active?.path ?? ''} />
          <CaptionBar text={caption} />
          <PaperLayer card={card} head={config.head} />
          <Cursor />
        </>,
        brandLayer,
      )}
    </div>
  );
}

/** Mounts the stage with a demo's scenes. Call it once from demo.tsx, after stubApi(). */
export function mountDemo(config: DemoConfig) {
  const brandLayer = buildWindow();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const stage = <Stage config={config} brandLayer={brandLayer} />;

  ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          {config.wrap ? config.wrap(stage) : stage}
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
