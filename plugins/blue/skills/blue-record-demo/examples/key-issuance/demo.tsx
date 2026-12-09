// Demo: key issuance (BLU-292), the reference video for the house style. Fixtures, the fake API and the scenes.
// It imports the BLU-292 screens (bluefyn/backend#1837), so it runs only on a branch that has them.
// The dialogs, the reveal, the key lists and the Key security tab are the real components; only the API is faked.
import { useState } from 'react';
import { IconPlus } from '@tabler/icons-react';

import { Button } from '@/components/ui';
import { setStorageItem } from '@/lib/store/storage';
import { STORAGE_KEYS } from '@/lib/store/keys';
import { PublicApiKeyManagement } from '@/features/integrations/public-api-keys';
import { AgentsMcpTab } from '@/features/integrations/agent-keys';
import { KeySecurityTab } from '@/features/integrations/key-security';
import { CreateSdkKeyDialog } from '@/features/ai-spend/product/settings/create-sdk-key-dialog';
import { SdkKeysSection } from '@/features/ai-spend/product/settings/sdk-keys-section';
import { useAiSpendIngestKeys } from '@/features/ai-spend/api/ai-spend-product.queries';
import { CreateKeyDialog as OpenAiKeyDialog } from '@/features/ai-spend/teams/create-key-dialog';
import type { TeamSourceAccess } from '@/features/ai-spend/teams/team-sources';

import { mountDemo, stubApi } from './stage';

setStorageItem(STORAGE_KEYS.AUTH_USER, {
  id: 'user-1',
  auth0UserId: 'auth0|video',
  email: 'ada@acme.test',
  name: 'Ada Lovelace',
  picture: '',
  clientId: 'client-1',
  clientName: 'Acme',
  role: 'owner',
});

// ── Fixtures ────────────────────────────────────────────────────────────────

const DAY_MS = 86_400_000;
const iso = (days: number) => new Date(Date.now() + days * DAY_MS).toISOString();

const PUBLIC_CATALOG = [
  ['ingestion', 'Ingestion', 'List record schemas', 'Submit and dry-run records'],
  ['end-clients', 'End clients', 'Read end clients and their entities', 'Create, update and archive end clients'],
  ['commercial-terms', 'Commercial terms', 'Poll commercial-terms extractions', 'Submit commercial terms for AI extraction'],
  ['pricing-templates', 'Pricing templates', 'Poll pricing-template extractions', 'Submit agreements for template extraction'],
  ['ai-usage', 'AI usage', 'Read AI usage and cost summaries', 'Name AI usage customers and features'],
  ['ar-invoices', 'AR invoices', 'List and retrieve AR invoices', 'Same access as AR invoices read'],
]
  .flatMap(([feature, featureLabel, read, write]) => [
    { scope: `${feature}:read`, feature, featureLabel, description: read, isWrite: false, autoIncluded: false },
    { scope: `${feature}:write`, feature, featureLabel, description: write, isWrite: true, autoIncluded: false },
  ])
  .concat([
    { scope: 'provisioning:write', feature: 'provisioning', featureLabel: 'Provisioning', description: 'Report customer-side provisioning complete', isWrite: true, autoIncluded: false },
    { scope: 'webhooks:read', feature: 'webhooks', featureLabel: 'Webhooks', description: 'Read webhook endpoints and deliveries', isWrite: false, autoIncluded: false },
    { scope: 'webhooks:manage', feature: 'webhooks', featureLabel: 'Webhooks', description: 'Create, update and delete webhook endpoints', isWrite: true, autoIncluded: false },
    { scope: 'providers:read', feature: 'providers', featureLabel: 'Providers', description: 'List active PSP providers', isWrite: false, autoIncluded: true },
    { scope: 'entities:read', feature: 'entities', featureLabel: 'Entities', description: 'List your entities', isWrite: false, autoIncluded: true },
  ]);

const creator = { id: 'user-1', name: 'Ada Lovelace', email: 'ada@acme.test' };

const publicKeys = [
  { id: 'pk-1', name: 'Production ingestion', keyPrefix: 'bfp_Ab3f', scopes: ['ingestion:read', 'ingestion:write', 'end-clients:read', 'ai-usage:read', 'providers:read'], rateLimitTier: 'standard', status: 'active', expiresAt: iso(64), lastUsedAt: iso(-0.1), createdAt: iso(-26), createdBy: creator },
  { id: 'pk-2', name: 'Legacy ERP export', keyPrefix: 'bfp_9xQe', scopes: ['ar-invoices:read', 'providers:read'], rateLimitTier: 'standard', status: 'active', expiresAt: null, lastUsedAt: iso(-3), createdAt: iso(-200), createdBy: creator },
];

const AGENT_CATALOG = [
  ['transactions', 'Transactions', 'Search and read transactions', 'Flag and annotate transactions'],
  ['fees', 'Fees', 'Read fee breakdowns and expectations', null],
  ['pnl', 'P&L', 'Read P&L by period and entity', null],
  ['end-clients', 'End clients', 'Read end clients', 'Create and update end clients'],
  ['quotes', 'Quotes', null, 'Create pricing quotes'],
].flatMap(([feature, featureLabel, read, write]) =>
  [
    read && { scope: `agent:${feature}:read`, tools: [`${feature}_read`], description: read, isWrite: false, feature, featureLabel },
    write && { scope: `agent:${feature}:write`, tools: [`${feature}_write`], description: write, isWrite: true, feature, featureLabel },
  ].filter(Boolean),
);

const agentKeys = [
  { id: 'ak-1', name: 'Claude Code (analytics)', keyPrefix: 'bfa_7Hn2', scopes: ['agent:transactions:read', 'agent:fees:read', 'agent:pnl:read'], status: 'active', notWorkingReason: null, expiresAt: iso(30), lastUsedAt: iso(-2), createdAt: iso(-60), createdBy: creator },
  { id: 'ak-3', name: 'Old Cursor key', keyPrefix: 'bfa_x0Pd', scopes: ['agent:transactions:read'], status: 'expired', notWorkingReason: null, expiresAt: iso(-5), lastUsedAt: iso(-40), createdAt: iso(-370), createdBy: creator },
];

const sdkKeys = [
  { id: 'sdk-1', name: 'Checkout service', keyPrefix: 'bfu_live_c7', environment: 'production', status: 'active', revokedAt: null, createdAt: iso(-41), lastUsedAt: iso(-0.01), eventsLast24h: 18_420, acceptedLast24h: 18_420, rejectedLast24h: 0 },
  { id: 'sdk-2', name: 'Support assistant', keyPrefix: 'bfu_test_4k', environment: 'staging', status: 'active', revokedAt: null, createdAt: iso(-12), lastUsedAt: iso(-0.2), eventsLast24h: 312, acceptedLast24h: 312, rejectedLast24h: 0 },
];

let created = 0;

// ── Key security: live counts and history follow the keys the video creates ─────

type KeyKind = 'public' | 'agent' | 'sdk' | 'legacy' | 'openai_team';
type KeyRef = { id: string; name: string; prefix: string; access: 'read' | 'write' | 'read_write' | null; features: string[]; expiresAt: string | null };

const ZERO: Record<KeyKind, number> = { public: 0, agent: 0, sdk: 0, legacy: 0, openai_team: 0 };
const LEGACY_KEY: KeyRef = { id: 'lk-1', name: 'ERP connector', prefix: 'bfk_7Tq2', access: null, features: [], expiresAt: null };
const openAiKeys: KeyRef[] = [{ id: 'oa-0', name: 'Research notebook', prefix: 'sk-...7Rx', access: null, features: [], expiresAt: null }];
const history: Record<string, unknown>[] = [];
let revokedAll = false;

const featureLabels = (catalog: ReadonlyArray<{ scope: string; featureLabel: string; autoIncluded?: boolean }>, scopes: string[]) => [
  ...new Set(catalog.filter((row) => scopes.includes(row.scope) && !row.autoIncluded).map((row) => row.featureLabel)),
];

function accessOf(scopes: string[]) {
  const reads = scopes.some((scope) => scope.endsWith(':read'));
  const writes = scopes.some((scope) => /:(write|manage)$/.test(scope));

  if (reads && writes) return 'read_write';

  return writes ? 'write' : 'read';
}

type PublicKey = (typeof publicKeys)[number];
type AgentKey = (typeof agentKeys)[number];
type SdkKey = (typeof sdkKeys)[number];

const publicRef = (key: PublicKey): KeyRef => ({ id: key.id, name: key.name, prefix: key.keyPrefix, access: accessOf(key.scopes), features: featureLabels(PUBLIC_CATALOG, key.scopes), expiresAt: key.expiresAt });
const agentRef = (key: AgentKey): KeyRef => ({ id: key.id, name: key.name, prefix: key.keyPrefix, access: accessOf(key.scopes), features: featureLabels(AGENT_CATALOG as Array<{ scope: string; featureLabel: string }>, key.scopes), expiresAt: key.expiresAt });
const sdkRef = (key: SdkKey): KeyRef => ({ id: key.id, name: key.name, prefix: key.keyPrefix, access: null, features: [], expiresAt: null });

/** Adds an event as the newest; call it oldest first. */
function record(action: string, rest: Record<string, unknown>, minutesAgo = 0) {
  history.unshift({
    id: `h${history.length + 1}`,
    at: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    actor: { userId: 'user-1', email: 'ada@acme.test' },
    kind: null,
    key: null,
    previousName: null,
    how: null,
    revokedAll: null,
    action,
    ...rest,
  });
}

record('api_key.created', { kind: 'legacy', key: LEGACY_KEY }, 60 * 24 * 300);
record('api_key.created', { kind: 'public', key: publicRef(publicKeys[1]) }, 60 * 24 * 200);
record('api_key.created', { kind: 'agent', key: agentRef(agentKeys[0]) }, 60 * 24 * 60);
record('api_key.created', { kind: 'sdk', key: sdkRef(sdkKeys[0]) }, 60 * 24 * 41);
record('api_key.created', { kind: 'public', key: publicRef(publicKeys[0]) }, 60 * 24 * 26);
record('api_key.created', { kind: 'sdk', key: sdkRef(sdkKeys[1]) }, 60 * 24 * 12);
record('api_key.created', { kind: 'openai_team', key: openAiKeys[0] }, 60 * 24 * 5);

function liveKeys() {
  if (revokedAll) return [];

  const live = (key: { status: string }) => key.status === 'active';

  return [
    ...publicKeys.filter(live).map((key) => ({ kind: 'public' as const, key: publicRef(key) })),
    ...agentKeys.filter(live).map((key) => ({ kind: 'agent' as const, key: agentRef(key) })),
    ...sdkKeys.filter(live).map((key) => ({ kind: 'sdk' as const, key: sdkRef(key) })),
    { kind: 'legacy' as const, key: LEGACY_KEY },
    ...openAiKeys.map((key) => ({ kind: 'openai_team' as const, key })),
  ];
}

function countsOf(keys: Array<{ kind: KeyKind }>) {
  const counts = { ...ZERO };

  for (const { kind } of keys) counts[kind] += 1;

  return counts;
}

const total = (counts: Record<string, number>) => Object.values(counts).reduce((sum, n) => sum + n, 0);

// ── The fake API: the real client, queries and mutations run on top ─────────────

type Body = { name: string; scopes: string[]; expiresAt?: string | null; environment?: string; confirmation?: string };

stubApi(async ({ method, path, url, body: raw, json }) => {
  const body = raw as Body;

  if (method === 'GET' && path === '/public-api-keys/catalog') return json(PUBLIC_CATALOG);

  if (method === 'GET' && path === '/public-api-keys') return json(publicKeys);

  if (method === 'POST' && path === '/public-api-keys') {
    created += 1;

    const prefix = `bfp_N${created}w8`;
    const key = { id: `pk-new-${created}`, name: body.name, keyPrefix: prefix, scopes: [...body.scopes, 'providers:read', 'entities:read'], rateLimitTier: 'standard', status: 'active', expiresAt: body.expiresAt ?? null, lastUsedAt: null, createdAt: new Date().toISOString(), createdBy: creator };

    publicKeys.unshift(key);
    record('api_key.created', { kind: 'public', key: publicRef(key) });

    return json({ ...key, key: `${prefix}Zq4mT0kVx2s9LrPq7YbHn3CwEuJd5Ka8` }, 201);
  }

  if (method === 'GET' && path === '/agent-keys/catalog') return json(AGENT_CATALOG);

  if (method === 'GET' && path === '/agent-keys') return json(agentKeys);

  if (method === 'POST' && path === '/agent-keys') {
    created += 1;

    const prefix = `bfa_N${created}k3`;
    const key = { id: `ak-new-${created}`, name: body.name, keyPrefix: prefix, scopes: body.scopes, status: 'active', notWorkingReason: null, expiresAt: body.expiresAt ?? null, lastUsedAt: null, createdAt: new Date().toISOString(), createdBy: creator };

    agentKeys.unshift(key);
    record('api_key.created', { kind: 'agent', key: agentRef(key) });

    return json({ ...key, plaintext: `${prefix}Vb7mQ2sLx9TzRk4WcPn8YhJd3Fe6Ga1` }, 201);
  }

  if (method === 'GET' && path === '/ai-spend/product/ingest-keys') return json(sdkKeys);

  if (method === 'POST' && path === '/ai-spend/product/ingest-keys') {
    const key = { id: 'sdk-new', name: body.name, keyPrefix: 'bfu_live_n1', environment: body.environment ?? 'production', status: 'active', revokedAt: null, createdAt: new Date().toISOString(), lastUsedAt: null, eventsLast24h: 0, acceptedLast24h: 0, rejectedLast24h: 0 };

    sdkKeys.unshift(key);
    record('api_key.created', { kind: 'sdk', key: sdkRef(key) });

    return json({ ...key, plaintext: 'bfu_live_n1_FAKEPartOnlyShownOnceQ8vR' }, 201);
  }

  if (method === 'POST' && path.endsWith('/keys') && path.startsWith('/ai-spend/groupings/')) {
    const key: KeyRef = { id: 'oa-1', name: body.name, prefix: 'sk-...dP2', access: null, features: [], expiresAt: null };

    openAiKeys.push(key);
    record('api_key.created', { kind: 'openai_team', key });

    return json({ key: { id: 'oa-1', name: body.name, redactedValue: 'sk-...dP2' }, name: body.name, redactedValue: 'sk-...dP2', secret: 'sk-proj-FAKE-PartOnlyShownOnce4Fv9KdP2' });
  }

  if (method === 'GET' && path === '/api-keys/revoke-all/preview') {
    const counts = countsOf(liveKeys());

    return json({ workspaceName: 'Acme Ltd', counts, total: total(counts), unreachableTeamKeys: 0 });
  }

  // The video's run succeeds for every kind; the harness covers a key OpenAI refuses.
  if (method === 'POST' && path === '/api-keys/revoke-all') {
    if (String(body.confirmation).trim() !== 'Acme Ltd') return json({ message: 'The confirmation doesn’t match the workspace name.' }, 400);

    await new Promise((resolve) => setTimeout(resolve, 1600));

    const live = liveKeys();
    const revoked = countsOf(live);

    for (const { kind, key } of live) record('api_key.revoked', { kind, key, how: 'revoke_all' });

    record('api_keys.revoked_all', { revokedAll: { counts: revoked, failed: [] } });
    revokedAll = true;

    for (const key of [...publicKeys, ...agentKeys, ...sdkKeys]) if (key.status === 'active') key.status = 'revoked';

    return json({ revoked, total: total(revoked), failed: [] });
  }

  if (method === 'GET' && path === '/api-keys/history') {
    const kind = url.searchParams.get('kind');

    return json({ items: history.filter((item) => !kind || item.kind === kind), nextCursor: null });
  }

  return undefined;
});

const OPENAI_SOURCE: TeamSourceAccess = {
  id: 'grouping-default',
  name: 'Default project',
  connectionId: 'connection-openai',
  connector: 'openai_platform',
  archived: false,
  capabilities: { pausePeople: false, groupingCap: false, groupingNoun: 'project', manageMembers: true, createKeys: true, renameKeys: true },
  where: 'Default project at OpenAI',
} as TeamSourceAccess;

// ── Scenes ─────────────────────────────────────────────────────────────────────

function SdkScene() {
  const keys = useAiSpendIngestKeys();
  const [open, setOpen] = useState(false);

  return (
    <>
      <SdkKeysSection keys={keys.data} isLoading={keys.isLoading} onCreate={() => setOpen(true)} onRotate={() => undefined} disconnectedAt={null} />
      <CreateSdkKeyDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

function OpenAiScene() {
  const [open, setOpen] = useState(false);

  return (
    <section className="rounded-xl bg-card ring-1 ring-border">
      <div className="flex items-center justify-between gap-6 px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold">OpenAI keys</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Shared keys for this team’s automation. Their spend counts toward Platform.</p>
        </div>
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
          <IconPlus className="size-4" />
          Create key
        </Button>
      </div>
      <OpenAiKeyDialog open={open} onOpenChange={setOpen} team={{ id: 'team-platform', name: 'Platform' }} sources={[OPENAI_SOURCE]} />
    </section>
  );
}

mountDemo({
  head: 'Product update, November 2026',
  scenes: {
    public: { path: 'Settings / Integrations / Public API', render: () => <PublicApiKeyManagement /> },
    agents: { path: 'Settings / Integrations / Agents', render: () => <AgentsMcpTab /> },
    sdk: { path: 'AI Spend / Settings / SDK keys', render: () => <SdkScene /> },
    openai: { path: 'AI Spend / Teams / Platform', render: () => <OpenAiScene /> },
    security: { path: 'Settings / Integrations / Key security', render: () => <KeySecurityTab /> },
  },
});
