# ADR-003: AWS Graviton ARM64 Lambda and Empirical Power Tuning

**Status:** Accepted  
**Date:** 2026-11-30  
**Well-Architected Pillars:** Sustainability (`SUS03-BP04`), Cost Optimization (`COST06-BP02`), Performance Efficiency (`PERF02-BP03`)

## Context

`GridWatchApiFunction` initially ran on `x86_64` with uncalibrated memory allocation, leading to higher compute energy intensity and suboptimal duration-to-cost efficiency (`F-06`, `F-07`).

## Decision

1. Migrate both `GridWatchApiFunction` and `GridWatchCompactorFunction` to `arm64` (AWS Graviton2) in `infra/template.yaml`.
2. Benchmark `gridwatch-api-handler` empirically across 5 memory configurations (`256 MB`, `512 MB`, `1024 MB`, `1536 MB` and `1792 MB`) using `scripts/power_tune.py` (`benchmarks/power_tuning.json`).

## Empirical Power-Tuning Evidence

| Memory (MB) | Avg Duration (ms) | Billed GB-s / Req | Est. Cost / 1M Req (USD) | Efficiency Score |
| :--- | :--- | :--- | :--- | :--- |
| 256 MB | 1,711.20 ms | 0.4278 | $5.9040 | 1.2840 |
| **512 MB (Winner)** | **1,146.71 ms** | **0.5734** | **$7.8448** | **1.1897** |
| 1024 MB | 1,266.46 ms | 1.2665 | $17.0862 | 2.0272 |
| 1536 MB | 1,224.52 ms | 1.8368 | $24.6905 | 2.6520 |
| 1792 MB | 1,091.39 ms | 1.9099 | $25.6659 | 2.6736 |

## Measured Impact & Trade-offs

- **512 MB Winner:** Cut average duration by `33%` vs `256 MB` (`1,711.20 ms` to `1,146.71 ms`) while achieving the best combined cost-latency efficiency score (`1.1897`), avoiding the `2.2x` to `3.3x` cost jump seen at `1024 MB` to `1792 MB`.
- **Graviton2 (`arm64`):** Delivers superior performance per watt for Python 3.12 JSON, boto3 and Athena workloads with zero code changes required.
