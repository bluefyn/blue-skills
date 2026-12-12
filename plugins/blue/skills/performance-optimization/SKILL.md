---
name: performance-optimization
description: "Profiles and improves slow pages, endpoints, jobs or queries, including Core Web Vitals and N+1 regressions."
---

# Performance Optimization

> Adapted for this repo on 2026-10-28 from `addyosmani/agent-skills` (`skills/performance-optimization`): measurement through the chrome-devtools MCP and `LoggerService`, keyset pagination, results in the PR, and no tooling this repo doesn't have. Edit it here, in blue-skills.

Reproduce the slow operation on representative data. Record the command, dataset, device or network, warm or cold cache, sample count and observed variance. Use the performance target in the spec when available.

## Core Web Vitals Targets

| Metric | Good | Needs Improvement | Poor |
|--------|------|-------------------|------|
| **LCP** (Largest Contentful Paint) | ≤ 2.5s | ≤ 4.0s | > 4.0s |
| **INP** (Interaction to Next Paint) | ≤ 200ms | ≤ 500ms | > 500ms |
| **CLS** (Cumulative Layout Shift) | ≤ 0.1 | ≤ 0.25 | > 0.25 |

## Locate the bottleneck

| Symptom | Evidence |
|---|---|
| First load, layout shift | Network waterfall, TTFB, blocking assets, bundle sizes and layout shift attribution |
| Slow interaction or navigation | Browser trace for long tasks, reflows, repeated renders and sequential fetches |
| One slow endpoint | `LoggerService` timings, query count per request and a query plan on representative data |
| Many slow endpoints | Pool waits versus execution time, lock contention, CPU, garbage collection and downstream latency |

Use the host profiler or browser trace. For SQL, `EXPLAIN ANALYZE` executes the statement. Use an authorized, safe dataset. A sequential scan alone doesn't justify an index.

## Test one change at a time

Read the relevant example in [optimization patterns](references/optimization-patterns.md) for N+1 queries, keyset pagination, indexes, connection pools, caching, rendering or bundles. Preserve tenant and permission boundaries. Include all response-varying inputs in cache keys and avoid caching balances or permissions that must be current.

Repeat the baseline under identical conditions. Keep a change only when the improvement exceeds run-to-run noise, the behavior is intact and affected tests pass. Otherwise undo only your experiment. Report before and after, variance, retained and rejected attempts and any unmet target. Add a regression test when the metric is stable enough.
