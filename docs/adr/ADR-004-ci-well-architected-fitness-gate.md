# ADR-004: Automated Well-Architected CI Architecture Fitness Gate

**Status:** Accepted  
**Date:** 2026-11-30  
**Well-Architected Pillars:** Operational Excellence (`OPS04`, `OPS11-BP02`), Security (`SEC08`, `SEC09`), Cost Optimization (`COST02-BP01`)

## Context

Manual Well-Architected reviews identify architectural drift at a point in time, yet future pull requests can silently reintroduce `x86_64` Lambda functions, unthrottled API Gateway routes, unpartitioned JSON tables or missing security headers.

## Decision

1. Implement a 12-check automated architecture fitness gate in `scripts/wa_fitness_check.py` and run it on every push and pull request via `.github/workflows/wa-guardrails.yml`.
2. Enforce all 12 verified Well-Architected invariants in CI:
   - `SUS03-BP04`: `arm64` Graviton Lambda architecture (fail on `x86_64`)
   - `SUS04-BP02` and `PERF03-BP04`: `ParquetHiveSerDe` with `projection.enabled: "true"`
   - `COST03-BP03`: S3 `GLACIER_IR` `LifecycleConfiguration`
   - `COST08-BP02`: API Gateway `DefaultRouteSettings` throttling
   - `COST02-BP01`: Mandatory `Project`, `Environment` and `CostCenter` tags
   - `PERF03-BP05`: DynamoDB TTL query cache integration in `backend/app.py`
   - `PERF01-BP04`: Cold Parquet scan `< 5.0 MB` and `>= 99%` reduction in `benchmarks/comparison.json`
   - `COST10-BP01`: `NightlyCompactionSchedule` and `GridWatchCompactorFunction`
   - `SUS03-BP02`: `PreWarmerSchedule` and `prewarm_overview` handler
   - `SEC08/SEC09`: `FrontendResponseHeadersPolicy`, `aws:SecureTransport` and `PublicAccessBlockConfiguration`
   - `OPS04/PERF05`: `Tracing: Active` (AWS X-Ray) on all Lambda functions
   - `OPS04`: `GridWatchOpsDashboard` (`AWS::CloudWatch::Dashboard`)
3. Pair the fitness gate with `45` unit and regression tests (`tests/`) plus frontend Vitest and `tsc && vite build` checks.

## Cross-Pillar Trade-offs

- **Deployment Velocity vs Governance:** Strict CI checks block merges if any guardrail is removed, adding ~15 seconds to CI pipelines in exchange for permanent protection against cost, security and sustainability regressions.
