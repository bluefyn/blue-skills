# Local Slack agent — reference

## Moving parts

| Piece | Where | Notes |
|---|---|---|
| Tunnel + manifest generator | `pnpm slack-agent:local tunnel [--relay-port=3010] [--callback-origin=http://localhost:3000]` (`scripts/slack-agent-local.sh`) | cloudflared quick tunnel → OAuth relay → core-api, and `tmp/slack-agent-local/slack-app.local.yaml` with the tunnel host substituted. New URL every run. Ctrl+C stops the tunnel and the relay. |
| OAuth relay | `scripts/slack-agent-local/oauth-relay.mjs`, port 3010, started by `tunnel` | Answers `GET /api/slack/oauth/callback` with a 302 to the same path and query on `--callback-origin` (default `http://localhost:<port>`, loopback only). Passes every other request to core-api unchanged. It exists because the install route binds the callback to the browser with a cookie on the API host the web app called (BLU-219 F-47), and Slack returns the browser to the tunnel host, which never gets that cookie. The binding check itself is unchanged. |
| Built bundles | `pnpm slack-agent:local services start\|stop\|restart\|status [--build] [--only=core-api\|worker]` | Frees 3000/3001, starts `dist/apps/*/main.js` with the env files, logs to `tmp/slack-agent-local/`, waits for `/health`. |
| Synthetic event replay | `pnpm slack-agent:local event --team-id=T… --channel-id=D… --slack-user-id=U… --text='…' [--channel-type=im]` | Signs with `SLACK_SIGNING_SECRET` from `apps/core-api/.env`; refuses non-localhost. Needs a connected `slack_workspaces` row (bot token) to post replies. |
| Inbound HTTP | core-api `POST /api/slack/{events,commands,interactivity,oauth/callback}` (port 3000) | Signature guard = `SLACK_SIGNING_SECRET`; OAuth = `SLACK_CLIENT_ID/SECRET`, `SLACK_STATE_SECRET`, `SLACK_OAUTH_REDIRECT_URL`. |
| Agent turns | worker (port 3001), queue `slack-agent` | Bot token from `slack_workspaces` (encrypted). Knowledge-bundle `.md` files are webpack assets → rebuild after editing prompts. |
| Health config | `SlackConfigHealthService` boot warning | "Slack integration is not fully configured" lists the missing vars. |

## Slack app

- Existing local app: **"Bluefyn local (Max)"**, App ID `A0C4EUZQVA8`, slash command `/bluefyn-local`,
  bot user `U0C4F4MLL6Q` in workspace `T0A2RRYB0P2`. Reuse it: api.slack.com/apps/A0C4EUZQVA8 →
  *App Manifest* → replace the tunnel host in `slash_commands[].url`, `oauth_config.redirect_urls`,
  `settings.event_subscriptions.request_url`, `settings.interactivity.request_url` → Save.
  Slack verifies the events URL on save, so core-api must already be up behind the new tunnel.
- New app (another developer / a lost app): open
  `https://api.slack.com/apps?new_app=1&manifest_yaml=<url-encoded generated manifest>` — the
  "Create from a manifest" dialog opens pre-filled. Give `display_information.name`,
  `bot_user.display_name` and the slash command a distinct `local` suffix, pick the workspace,
  Next → Create. Cancel Slack's own "Allow" install screen; the platform installs through
  Add to Slack (that is what stores the token). In the dialog, extension clicks on the cards do
  not register — select via JS `element.click()` on `[role=option]` / the trigger button.
- Credentials: `SLACK_CLIENT_ID` is public (also in the OAuth URL). The **Client Secret and
  Signing Secret must be pasted by the human** (Basic Information → Show). `SLACK_STATE_SECRET`
  = `openssl rand -hex 32`.

## `apps/core-api/.env` block

```bash
SLACK_CLIENT_ID=10093882374784.12150985845348
SLACK_CLIENT_SECRET=            # human pastes
SLACK_SIGNING_SECRET=           # human pastes
SLACK_STATE_SECRET=<openssl rand -hex 32>
SLACK_OAUTH_REDIRECT_URL=https://<tunnel-host>/api/slack/oauth/callback
```

The worker needs no Slack vars (token comes from the DB); `FRONTEND_URL=http://localhost:4000`
already lives in the root `.env`. A Slack invoice's Send button runs in core-api, which signs the
hosted link with its own `EMBED_TOKEN_SECRET`: `ar.invoices.send` in the worker only posts the card.
Sending for real emails the recipients, so keep `CUSTOMERIO_APP_API_KEY` blank locally unless you mean to.

## Local data + flags (demo-company)

```sql
select team_id, client_id, status, needs_reauth, granted_scopes from slack_workspaces;
select feature_key, is_enabled from client_features where client_id = '<client>';
insert into client_features (id, client_id, feature_key, is_enabled, created_at, updated_at)
  values (gen_random_uuid(), '<client>', 'agent.pricing-flow', true, now(), now());
```

The Slack user must map to a `users` row of the SAME client (email match, or `slack_member_id`).
Approval clicks additionally need the clicker to be an eligible approver for the item.

## Driving Slack web (Chrome extension)

- Open the app DM: sidebar *Agents & tools* → the local app card → *Messages*. Direct URLs with a
  user/app id redirect to the last DM; `cmd+k` and the top search steal typing into the composer —
  if text lands in the wrong composer, clear it via `.ql-editor` innerHTML before sending.
- Type, wait ~1 s, then send `Return` as a separate action (type+Enter races the editor).
- Attachments: `find` the hidden `input[type=file]` (`data-qa="file_upload"`) and use
  `file_upload`; then click the composer and type. Slack shows a `file_share` message.
- Read the thread from `.p-threads_flexpane` innerText (virtual list hides old items); Block Kit
  buttons often do not appear in the accessibility tree — zoom, then click by coordinates.
- Modals: inputs are reachable by ref (`read_page` interactive); submit by clicking the modal's
  primary button coordinates if a ref click does nothing.

## Verifying a turn

```sql
select tool_name, status, error_code, result_row_count, created_at
  from agent_tool_invocations where surface = 'slack' order by created_at desc limit 10;
```

- Worker log (ANSI-stripped): `Processing Slack agent job`, `AI tool execution completed`,
  `Slack agent message completed`; `DEBUG` lines name skipped context (`file lookup unavailable`,
  `thread context unavailable`) — read the `error:` field two lines below.
- core-api log: `Enqueued Slack message for agent run` per accepted event; a 401 means the
  signing secret differs from the app's.

## Known failures and their causes

| Symptom | Cause / fix |
|---|---|
| `invalid_arguments (missing required field: channel)` on `conversations.replies` | JSON body sent to a read method — `SlackApiService.call` form-encodes scalar-only calls (fixed 2026-09-25); keep it that way. |
| `invalid input value for enum ar_billing_status` in the worker | Local DB drift — run the migrations. |
| "guided pricing flow is disabled for this workspace" | `agent.pricing-flow` client feature missing. |
| `DocuSign token grant rejected … expired_client_token` after an approval | Local DocuSign connection expired; env only, not the agent. |
| Agent says "I'll import…" and stops | Prompt regression — the shared `ar-event-import` OKF playbook requires the tool call in the same turn (the attachment note is data only: names, sizes, origin). |
| Slack retries / duplicate replies | core-api restarted while an event was in flight; wait for health before sending. |
| `EADDRINUSE 3000/3001` | Orphaned bundle — `pnpm slack-agent:local services restart` frees the port. |
| Add to Slack lands back on the web app with `reason=state_mismatch` | The callback ran on a host without the binding cookie. Start Add to Slack from the web app on `localhost:4000`, in the same browser, with `tunnel` (and so the relay) running. If the web app calls the API on another loopback host (`VITE_API_BASE_URL=http://127.0.0.1:3000/api`), pass that origin: `tunnel --callback-origin=http://127.0.0.1:3000`. A link copied to another browser fails like this on purpose. |
| `tunnel` exits with "Port 3010 is taken" | An old relay or another service holds it: stop it, or pass `--relay-port=<free port>`. |
