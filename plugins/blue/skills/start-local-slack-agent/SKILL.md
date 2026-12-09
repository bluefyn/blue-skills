---
name: start-local-slack-agent
description: >-
  Run and QA the Slack agent locally: Cloudflare tunnel, the local Slack app, core-api and worker
  bundles, Add to Slack, then live DM tests checked against logs and the database. Use when the
  user wants to test, run, connect, debug or QA the Slack agent locally or during development,
  mentions the local Slack app, `pnpm slack-agent:local` or the tunnel, Slack events not arriving
  locally, or reproducing a Slack thread bug on their machine.
argument-hint: '[up|test|restart|status|down] [scenario or Slack thread link]'
---

# Start the local Slack agent

Real Slack ↔ local backend round trip. Everything here is local-dev only; never point the dev/prod
Slack apps ("Bluefyn agent", "Bluefyn agent dev") at your machine. Details, gotchas and
verification queries: [REFERENCE.md](REFERENCE.md).

## Argument (`$ARGUMENTS`)

Default `up` then `test`. **up** — preflight, tunnel, app URLs, env, build + start both bundles, Add
to Slack, confirm the `slack_workspaces` row. **test** — run the scenario(s) in a DM and verify each
turn against the worker log, `agent_tool_invocations` (surface `slack`) and the domain tables; a
pasted Slack thread link means reproduce that thread locally first, then fix, then re-run.
**restart** — `pnpm slack-agent:local services restart --build`. **status** — `pnpm slack-agent:local
services status` + tunnel URL + workspace row. **down** — see Teardown.

## Quick start (already-configured machine)

```bash
pnpm slack-agent:local tunnel                     # keep running; tunnel + OAuth relay, prints Public URL + manifest
pnpm slack-agent:local services restart --build   # build once (nx run-many), free 3000/3001, start both, wait for /health
```

Then update the app's four URLs to the new tunnel host (api.slack.com/apps/A0C4EUZQVA8 → App
Manifest), set `SLACK_OAUTH_REDIRECT_URL` in `apps/core-api/.env`, restart core-api, and DM
"Bluefyn local" from Slack. The tunnel URL changes on every run.

## Workflow

1. **Preflight.** `docker compose up -d postgres redis minio minio-init`; `brew install cloudflared` once;
   local DB migrated (`TS_NODE_TRANSPILE_ONLY=true pnpm migrate:up` — drift shows up as enum
   errors in the worker, e.g. `no_active_plan`); pick the client (one client per workspace,
   demo-company locally) and enable its flags: `slack-agent`, plus `agent.pricing-flow` for the
   guided pricing/agreement flow (`client_features`).
2. **Tunnel + app.** Run the tunnel; reuse the existing local app when it exists (see REFERENCE
   → *Slack app*), otherwise create one from the generated manifest with a distinct name and
   slash command. Secrets: the human pastes `SLACK_CLIENT_SECRET` and `SLACK_SIGNING_SECRET` into
   `apps/core-api/.env` — the harness blocks reading them from the browser; do not try to route
   them through clipboard, downloads or a local endpoint. You fill the non-secret vars yourself.
3. **Run.** Built bundles, not `nx serve` (unreliable for these two apps):
   `pnpm slack-agent:local services restart --build` builds, frees orphaned ports, starts both with
   the right env files, logs to `tmp/slack-agent-local/`, and waits for `/health`. core-api must log NO
   "Slack integration is not fully configured" warning.
4. **Connect.** Web app on :4000 → sign in (Google SSO; Auth0 shows two consents; org picker) →
   Integrations → Slack → Add to Slack → Allow. Confirm the `slack_workspaces` row and that
   `granted_scopes` carries `files:read`, `channels:history`, `assistant:write`. The install
   finishes only in the browser that clicked Add to Slack (REFERENCE → *OAuth relay*, and the
   `state_mismatch` row under *Known failures*).
5. **Test in Slack** (Chrome, user's session): Agents & tools → open the local app → Messages.
   Every top-level DM is a new task thread; follow-ups go in the thread reply box. Attach files
   through the hidden composer `input[type=file]` (`file_upload` tool), never the picker. Read
   answers from the thread flexpane; Block Kit buttons/modals need coordinate clicks. Gotchas in
   REFERENCE → *Driving Slack web*.
6. **Verify every turn** with the worker log + `agent_tool_invocations` (surface `slack`) + the
   domain tables, not the prose. `pnpm slack-agent:local event` replays a signed synthetic event
   without the tunnel for repeat tests.
7. **After any code or bundle-`.md` change:** rebuild the affected app(s) and restart — no hot
   reload; a cached Nx build is fine only when inputs really did not change.
8. **Teardown.** `pnpm slack-agent:local services stop`, `pkill cloudflared`. The app's URLs go stale with the
   tunnel; leave a note in the handoff.

## Definition of done for a Slack QA session

- The scenario ran through Slack itself (not the synthetic helper alone) and the reply matches
  the DB state you checked.
- Logs show no unexpected `ERROR`/`WARN` from `SlackAgentRunService`, intake, or the tool pipeline.
- Anything fixed has a unit test, and the rebuilt bundle re-ran the scenario.
