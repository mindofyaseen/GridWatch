# ADR-002: DynamoDB 300s TTL Query Cache and EventBridge Pre-Warmer

**Status:** Accepted  
**Date:** 2026-11-30  
**Well-Architected Pillars:** Performance Efficiency (`PERF03-BP05`), Sustainability (`SUS03-BP02`), Cost Optimization (`COST08-BP02`)

## Context

Even after reducing cold Amazon Athena Parquet scans to `1.25 MB` per building and `9.46 MB` per portfolio overview, repeated dashboard refreshes and concurrent user sessions still incurred avoidable Athena query startup overhead (`~800 ms` to `2,200 ms`) and unnecessary query scans. Furthermore, the first visitor after cache expiration experienced a cold Athena scan (`F-13`).

## Decision

1. Provision `GridWatchQueryCache` (`gridwatch-query-cache`) in `infra/template.yaml` using DynamoDB `PAY_PER_REQUEST` with a `300`-second `TimeToLiveSpecification` (`expires_at`).
2. Read from `GridWatchQueryCache` before invoking Athena in `/api/overview`, `/api/buildings/{id}/telemetry`, `/api/heatmap`, `/api/esg-brief` and `/api/forecast/{building_id}`, while keeping `?nocache=true` available for live Cold Parquet proof.
3. Add `PreWarmerSchedule` (`rate(5 minutes)`) on `GridWatchApiFunction` sending `{"action": "prewarm_overview"}` to refresh `overview_v2` proactively, closing finding `F-13`.

## Measured Impact

- **Warm Cache Data Scanned:** `0.00 MB` (`-100.0%` vs `730.10 MB` v1 baseline).
- **Warm Cache Engine Time:** `4 ms` to `5 ms` (`-99.85%` vs `2,731.4 ms` v1 baseline).
- **Estimated Cloud CO2 per Request:** `0.0002 g` (`-99.92%` vs `0.2376 g` v1 baseline).

## Cross-Pillar Trade-offs

- **Freshness vs Latency and Cost:** A `300`-second TTL introduces up to 5 minutes of analytics staleness for cached aggregates in exchange for near-zero read cost, sub-10ms cache lookup and `100%` elimination of repeat Athena scans.
