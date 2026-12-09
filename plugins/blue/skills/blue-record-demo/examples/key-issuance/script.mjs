// Direction for the key issuance product update video (BLU-292), the reference for pacing and captions.
// Usage: node script.mjs <frames-dir>   (make-video.sh runs it; Vite must serve apps/web on :4410)
import { direct } from './record-lib.mjs';

// The dates follow the day of the recording, so the script runs in any month and the cards match the screens.
const today = new Date();
/** The public key's expiry: the dialog's 90-day preset. */
const publicExpiry = new Date(today.getTime() + 90 * 86_400_000);
/** The agent key's expiry: the 15th of next month, which the script picks in the calendar. */
const agentExpiry = new Date(today.getFullYear(), today.getMonth() + 1, 15);
/** A date as the cards print it: 15 DEC 2026. */
const onCard = (date) => `${date.getDate()} ${date.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()} ${date.getFullYear()}`;
/** The calendar names a day "Tuesday, December 15th, 2026"; this is the part the script looks for. */
const agentExpiryDay = agentExpiry.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });

await direct(import.meta.url, async ({ page, card, logo, scene, caption, click, type, press, zoom, pointAt, hold, dialog, poster }) => {
  /** The CopyBlock around the nth Copy button in the open dialog. */
  const copyBlock = (n) =>
    dialog()
      .getByRole('button', { name: /copy/i })
      .nth(n)
      .locator(`xpath=ancestor::div[contains(concat(' ', normalize-space(@class), ' '), ' ring-1 ')][1]`);

  await logo('Product update, November 2026');
  await card({
    kind: 'intro',
    label: 'Product update',
    title: 'Choose what each key can do, and when it expires',
    body: 'The full key appears once. After that, Bluefyn shows only its first characters.',
    sheet: {
      title: 'Billing sync',
      rows: [
        ['Access', 'READ AND WRITE'],
        ['Expires', onCard(publicExpiry)],
      ],
      secret: { label: 'Key', prefix: 'bfp_N1w8', tail: 'Zq4mT0kVx2s9LrPq7YbHn3CwEuJd5Ka8' },
    },
  });
  await hold(6800);

  // 1. Public API keys
  await card({
    kind: 'section',
    path: 'Settings / Integrations / Public API',
    title: 'Public API keys',
    detail: 'For systems that call the Bluefyn API',
    plate: { ground: 'blue', records: [{ cells: ['bfp_N1w8••••••', 'READ AND WRITE', 'ALL FEATURES', '90 DAYS'] }] },
  });
  await scene('public');
  await hold(3200);
  await card(null);
  await hold(900);

  await click(page.getByRole('button', { name: 'Create key' }).first());
  await caption('Creating a key takes three steps');
  await hold(900);
  await caption('Name it after the system that will use it');
  await type('Billing sync');
  await hold(700);
  await caption('Choose read, write, or both');
  await click(dialog().getByText('Read and write', { exact: true }), { after: 1100 });
  await click(dialog().getByRole('button', { name: 'Next' }), { after: 600 });
  await caption('Pick the features it can reach');
  await click(dialog().getByRole('button', { name: 'Select all' }), { after: 1500 });
  await click(dialog().getByRole('button', { name: 'Next' }), { after: 500 });
  await caption('Keys expire in 90 days unless you pick another time');
  await hold(1700);
  await caption('No expiration is allowed, with a warning');
  await click(dialog().getByText('No expiration', { exact: true }), { after: 2000 });
  await click(dialog().getByText('90 days', { exact: true }), { after: 700 });
  await click(dialog().getByRole('button', { name: 'Create key' }), { after: 400 });
  await dialog().getByRole('button', { name: /stored the key/i }).waitFor();
  await caption('The full key appears once. Copy it now.');
  await zoom(copyBlock(0), 1.7);
  await click(dialog().getByRole('button', { name: /copy/i }).first(), { after: 1300 });
  await zoom(null);
  await caption('It closes only when you confirm you stored the key');
  await press('Escape');
  await hold(1300);
  await click(dialog().getByRole('button', { name: /stored the key/i }), { after: 600 });
  await caption('The list shows access, features and expiry, but not the key');
  // The row is wider than a zoomed window: start on its name, access and features, then pan to its expiry.
  await zoom(page.getByText('Billing sync', { exact: true }).first(), 1.7);
  await pointAt(page.getByText('Billing sync', { exact: true }).first(), 700);
  await hold(1300);
  await zoom(page.getByText(/^Expires /).first(), 1.7);
  await pointAt(page.getByText(/^Expires /).first(), 600);
  await hold(1500);
  await zoom(null);
  await caption(null);

  // 2. Agent and MCP keys
  await card({
    kind: 'section',
    path: 'Settings / Integrations / Agents',
    title: 'Agent and MCP keys',
    detail: 'For Claude, Cursor, VS Code and Codex',
    plate: { ground: 'navy', records: [{ cells: ['bfa_N2k3••••••', 'READ', 'TRANSACTIONS, P&L', onCard(agentExpiry)] }] },
  });
  await scene('agents');
  await hold(3200);
  await card(null);
  await hold(900);

  await click(page.getByRole('button', { name: 'Create agent key' }));
  await caption('Agent keys use the same steps');
  await type('Claude Code - finance');
  await hold(600);
  await click(dialog().getByRole('button', { name: 'Next' }), { after: 500 });
  await caption('Read access can’t use Quotes, so the dialog turns it off');
  await click(dialog().getByText('Transactions', { exact: true }), { after: 350 });
  await click(dialog().getByText('P&L', { exact: true }), { after: 350 });
  await zoom(dialog().getByText('Quotes', { exact: true }), 1.6);
  await pointAt(dialog().getByText('Quotes', { exact: true }), 600);
  await hold(1600);
  await zoom(null);
  await click(dialog().getByRole('button', { name: 'Next' }), { after: 500 });
  await caption('Agent keys must expire within a year');
  await pointAt(dialog().getByText('No expiration', { exact: true }), 600);
  await hold(1600);
  await caption('Pick a preset or an exact date');
  await click(dialog().getByText('Custom date', { exact: true }), { after: 500 });
  await click(dialog().getByRole('button', { name: /pick a date/i }), { after: 700 });
  await click(page.getByRole('button', { name: /next month/i }), { after: 500 });
  await click(page.getByRole('button', { name: new RegExp(agentExpiryDay) }), { after: 600 });
  await click(page.getByRole('button', { name: /apply date/i }), { after: 1000 });
  await click(dialog().getByRole('button', { name: 'Create key' }), { after: 400 });
  await dialog().getByRole('button', { name: /stored the key/i }).waitFor();
  await caption('The installer prompts for the key, so it isn’t saved in your shell history');
  await click(dialog().getByRole('button', { name: /copy/i }).first(), { after: 900 });
  await zoom(copyBlock(1), 1.6);
  await pointAt(dialog().getByText(/install\.sh/).first(), 600);
  await hold(2000);
  await zoom(null);
  await click(dialog().getByRole('button', { name: /stored the key/i }), { after: 600 });
  await caption('The new key shows its access and the date it expires');
  await pointAt(page.getByText('Claude Code - finance', { exact: true }).first(), 700);
  await hold(2600);
  await caption(null);

  // 3. AI Spend keys
  await card({
    kind: 'section',
    path: 'AI Spend / Settings / SDK keys, and AI Spend / Teams',
    title: 'AI Spend keys',
    detail: 'SDK keys and team OpenAI keys get the same one-time reveal',
    plate: {
      ground: 'light',
      records: [{ cells: ['bfu_live_n1••••', 'SDK', 'PRODUCTION'] }, { cells: ['sk-...dP2', 'TEAM OPENAI', 'PLATFORM'] }],
    },
  });
  await scene('sdk');
  await hold(3200);
  await card(null);
  await hold(800);

  await caption('SDK keys appear once too');
  await click(page.getByRole('button', { name: 'Create key' }).first());
  await type('Billing worker');
  await hold(500);
  await click(dialog().getByRole('button', { name: 'Create key' }), { after: 400 });
  await dialog().getByRole('button', { name: /stored the key/i }).waitFor();
  await caption('The reveal includes the .env line, ready to paste');
  await zoom(copyBlock(1), 1.6);
  await click(dialog().getByRole('button', { name: /copy/i }).nth(1), { after: 1600 });
  await zoom(null);
  await click(dialog().getByRole('button', { name: /stored the key/i }), { after: 900 });

  await caption('So do team OpenAI keys');
  await scene('openai');
  await hold(700);
  await click(page.getByRole('button', { name: 'Create key' }));
  await press('Meta+A');
  await type('Nightly reports');
  await hold(500);
  await click(dialog().getByRole('button', { name: 'Create key' }), { after: 400 });
  await dialog().getByRole('button', { name: /stored the key/i }).waitFor();
  await caption('Copy it, then confirm you stored it');
  await click(dialog().getByRole('button', { name: /copy/i }).first(), { after: 1400 });
  await click(dialog().getByRole('button', { name: /stored the key/i }), { after: 600 });
  await caption(null);

  // 4. Revoke all keys and key history
  await card({
    kind: 'section',
    path: 'Settings / Integrations / Key security',
    title: 'Revoke all keys',
    detail: 'Stop every key in the workspace in one step',
    plate: {
      ground: 'night',
      records: [
        ['bfp_Ab3f••••', 'PUBLIC API'],
        ['bfp_9xQe••••', 'PUBLIC API'],
        ['bfp_N1w8••••', 'PUBLIC API'],
        ['bfa_7Hn2••••', 'AGENT'],
        ['bfa_N2k3••••', 'AGENT'],
        ['bfu_live_c7••', 'SDK'],
        ['sk-...dP2', 'TEAM OPENAI'],
      ].map((cells) => ({ cells, tone: 'red', verdict: 'REVOKED' })),
    },
  });
  await scene('security');
  await hold(4200);
  await card(null);
  await hold(900);

  const liveLine = page.getByText(/live keys:/).first();

  await caption('Key security counts the keys that work right now');
  await pointAt(liveLine, 700);
  await zoom(liveLine, 1.7);
  await hold(1900);
  await zoom(null);
  await caption('Revoke all keys stops every one of them');
  await click(page.getByRole('button', { name: 'Revoke all keys' }), { after: 800 });
  await caption('The dialog lists what stops working. It can’t be undone.');
  await zoom(dialog().getByRole('list', { name: 'What stops working' }), 1.5);
  await hold(2600);
  await zoom(null);
  await caption('Type the workspace name to turn on the button');
  await click(dialog().getByRole('textbox'), { after: 300 });
  await type('Acme Ltd');
  await hold(700);
  await click(dialog().getByRole('button', { name: 'Revoke all keys' }), { after: 200 });
  await caption('Every key stops working at once');
  await dialog().getByRole('button', { name: 'Done' }).waitFor();
  await hold(2200);
  await click(dialog().getByRole('button', { name: 'Done' }), { after: 900 });
  await caption('Key history records each change, never the key itself');

  const revokedAll = page.getByText('Revoked all keys', { exact: true }).first();

  await pointAt(revokedAll, 700);
  await zoom(revokedAll, 1.45);
  await hold(2800);
  await zoom(null);
  await caption(null);

  // The security moat, then where each key lives
  await card({
    kind: 'stack',
    label: 'Security moat',
    title: 'Five layers around every key',
    body: 'A leaked key reaches only the features it was given and stops on its expiry date. Revoke all keys stops every key at once.',
    layers: [
      { name: 'Access', detail: 'Read, write or both, per feature', face: { type: 'cells', on: [0, 2, 3, 6, 9] } },
      { name: 'Expiry', detail: '90 days unless you pick another', face: { type: 'figure', value: '90', unit: 'DAYS' } },
      { name: 'Shown once', detail: 'Then only its first characters', face: { type: 'text', lines: ['bfp_N1w8', '••••••••••'] } },
      { name: 'Key history', detail: 'Records each change, never the key', face: { type: 'lines' } },
      { name: 'Revoke all keys', detail: 'Stops every key in one step', face: { type: 'bars', label: 'REVOKED', tone: 'red' } },
    ],
  });
  await hold(5200);
  poster();
  await hold(4800);
  await card({
    kind: 'outro',
    title: 'Where to manage keys',
    rows: [
      ['Public API keys', 'Settings / Integrations / Public API'],
      ['Agent and MCP keys', 'Settings / Integrations / Agents'],
      ['AI Spend SDK keys', 'AI Spend / Settings / SDK keys'],
      ['Team OpenAI keys', 'AI Spend / Teams / a team'],
      ['Revoke all keys', 'Settings / Integrations / Key security'],
    ],
  });
  await hold(6800);
  await logo();
});
