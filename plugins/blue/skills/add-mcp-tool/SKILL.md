---
name: add-mcp-tool
description: Scaffold a new agent tool in libs/agent-tools (shared by the MCP server, copilot and Slack agent) with its tool class, zod input schema, test, AgentToolsModule registration, a scope if needed, and every catalog it must be synced into.
---

# /blue:add-mcp-tool

## Inputs you collect before writing code

1. `toolName` — dotted lowercase, e.g. `transactions.query` or `invoices.get`
2. `scope` — one of `AgentApiKeyScope.*` (or request new scope creation)
3. `inputSchema` — zod shape (fields, types, optionality)
4. `repositoryMethod` — which `libs/domain` repo method the handler should call
5. `description` — one-sentence agent-facing description (what the tool does + what it returns)

## Steps

1. Check `libs/agent-tools/src/tools/` for an existing file for this domain. If yes, append a new `registry.register({…})` block to its `onModuleInit`. If no, create `libs/agent-tools/src/tools/<domain>.tool.ts` using the template in `templates/tool.template.ts`.
2. If `scope` does not exist, add it to `libs/auth/src/types/agent-api-scopes.ts` (enum). Every MCP-enabled tool must also be added to `apps/core-api/src/app/agent-keys/dto/tool-catalog-response.dto.ts` (`TOOL_CATALOG`), including tools that reuse an existing scope.
3. If it's a new file, add the tool class to `libs/agent-tools/src/agent-tools.module.ts` providers (tenant tools live there — NOT in the mcp-server app module) and the `tools/index.ts` barrel.
4. Write a spec file alongside (pattern: `<domain>.tool.spec.ts`) verifying registration + that handler forwards `clientId` from context. Add the tool class to `libs/agent-tools/src/tenant-isolation.guard.spec.ts` (`TOOL_CLASSES`) and to the mcp e2e wiring (`apps/mcp-server/src/app/mcp/mcp.e2e.spec.ts`: providers + `READ_TOOLS`/`WRITE_TOOLS`). Sync the UI catalogs: `apps/web/src/features/integrations/ai-agents/skill-content.ts` (`TOOL_GROUPS` + its count-asserting test) and `packages/bluefyn-mcp-skill/SKILL.md`.
5. Verify with `pnpm nx run-many -t test -p agent-tools,mcp-server --runInBand`, the affected web skill/catalog test, and `pnpm nx build mcp-server`. The MCP suite must retain exact catalog parity and per-tool scope/invalid-write-input checks.
6. Write tools need `isWrite: true` and an explicit `:write` `requiredScope`; preserve business approval gates. Implement already-authorized changes without asking again. Executing a tool against real data is a separate action: obtain any missing authorization for its actual business effects before executing it.
7. Decide the tool's turn-trust lists in `libs/agent-tools/src/tool-names.ts`, and update `tool-names.spec.ts` to match. By default a chat turn refuses a new write when untrusted, and a new tool's result makes the turn untrusted. Read what the handler returns before adding it to `TRUSTED_RESULT_TOOLS` or `LABELLED_RESULT_TOOLS`. Only a write a person reviews before it takes effect belongs in `UNTRUSTED_TURN_WRITE_TOOLS`. A tool that fetches a URL from its arguments declares `urlArguments` and joins `url-tools.guard.spec.ts`.

> **Un-tenanted (procurement/research) tools** are NOT this skill: they are `AgentToolDefinition<…, TCtx>` classes listed in a `ToolCatalog<TCtx>` subclass + its `*ToolsModule`, and their allowlist constant lives in `libs/agent-tools/src/tool-names.ts` (spec-guarded). See `.claude/rules/agents.md`.

## Rules

- Handler MUST derive `clientId` from `ctx.clientId` — never from args.
- Tools requiring a chat conversation must set `mcpEnabled: false`. Keep them in the shared registry for chat, but omit them from MCP/key/UI/portable-skill catalogs. Do not exclude independent read helpers merely because they share a file with a conversation-bound workflow.
- Every tool MUST declare `rateLimit`. Default: `{ windowMs: 60_000, max: 60 }`.
- Return plain JS objects; the MCP server serializes them.
- BigNumber fields must be serialized to string (follow `.claude/rules/money.md`).
- If list-shaped, populate `rowCount: (r) => r.items.length` so audit gets a row count.
