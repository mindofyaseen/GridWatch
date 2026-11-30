# GridWatch

[![Live Demo](https://img.shields.io/badge/Live%20Demo-CloudFront%20HTTPS-059669?style=flat-square&logo=amazon-aws)](https://d1669xqhgwkqrb.cloudfront.net)
[![Well-Architected Maturity](https://img.shields.io/badge/WAR%20Maturity-5.0%20%2F%205%20(0%20Open)-059669?style=flat-square)](docs/WELL_ARCHITECTED_JOURNEY.md)
[![Cold Parquet Scan](https://img.shields.io/badge/Cold%20Athena%20Scan--99.83%25-0284c7?style=flat-square)](docs/adr/ADR-001-parquet-partition-projection.md)
[![CI Fitness Gate](https://img.shields.io/badge/CI%20Fitness%20Gate-12%20%2F%2012%20PASS-059669?style=flat-square)](docs/adr/ADR-004-ci-well-architected-fitness-gate.md)
[![Pytest Suite](https://img.shields.io/badge/Pytest-45%20%2F%2045%20PASS-059669?style=flat-square)](tests/)
[![License](https://img.shields.io/badge/License-MIT-0f2419?style=flat-square)](LICENSE)

GridWatch is an enterprise-grade Solar and Smart-Building Energy Waste Detector SaaS built on AWS for commercial buildings and solar microgrids.

## What Is GridWatch? (Plain-English Overview)

Commercial buildings routinely waste 15% to 30% of their electricity on after-hours HVAC overrides, drifting chillers and uncoordinated EV charging during peak utility tariffs. **GridWatch** turns 5-minute smart-meter and rooftop solar telemetry into an interactive 3D campus command center where:
1. **CFOs and Sustainability Directors** see exact monthly energy waste in USD, annualized savings potential and Scope 2 plus cloud carbon impact.
2. **Facility Engineers** inspect a 24-hour sun-arc 3D campus twin, pinpoint waste on a 12x24 heatmap, simulate equipment faults, forecast 7-day solar and battery dispatch and create persistent AWS work orders.
3. **Cloud Architects** verify live Well-Architected efficiency (`5.0 / 5` maturity, `0` open findings, `-99.83%` Athena scan drop) directly in the browser.

- **Well-Architected Journey (`v1` to `v5`)**: [docs/WELL_ARCHITECTED_JOURNEY.md](docs/WELL_ARCHITECTED_JOURNEY.md)
- **Architecture Decision Records (`docs/adr/`)**: [ADR-001](docs/adr/ADR-001-parquet-partition-projection.md) | [ADR-002](docs/adr/ADR-002-dynamodb-ttl-cache-and-prewarmer.md) | [ADR-003](docs/adr/ADR-003-graviton-arm64-power-tuning.md) | [ADR-004](docs/adr/ADR-004-ci-well-architected-fitness-gate.md)

## Live Links & Diff

- **Live 3D Solar SaaS App (CloudFront)**: https://d1669xqhgwkqrb.cloudfront.net
- **Backend API (API Gateway)**: https://bfg22w2rq1.execute-api.us-east-1.amazonaws.com
- **Before vs After Code Diff (`v1` to `v2`)**: https://github.com/mindofyaseen/GridWatch/compare/v1-baseline...v2-well-architected
- **Full Evolution (`v1` to `v3`)**: https://github.com/mindofyaseen/GridWatch/compare/v1-baseline...v3-enterprise-guardrails
- **Flagship Evolution (`v1` to `v4`)**: https://github.com/mindofyaseen/GridWatch/compare/v1-baseline...v4-flagship-product
- **Production-Complete (`v1` to `v5`)**: https://github.com/mindofyaseen/GridWatch/compare/v1-baseline...v5-production-complete

## Production-Complete v5 Capabilities

- **Stateful DynamoDB Workflows (`/api/rules`, `/api/workorders`, `/api/ingest`)**: Persistent custom alert rules engine (`GridWatchAlertRules`), persistent facility maintenance work orders (`GridWatchWorkOrders`) and live smart-meter ingestion (`POST /api/ingest`) writing to S3 `landing/` for nightly Parquet compaction.
- **7-Day Solar & BESS Dispatch Forecast (`GET /api/forecast/{building_id}`)**: Rolling 7-day Grid Import vs Rooftop Solar vs BESS Battery Discharge forecast cached in DynamoDB (300s TTL) with peak-tariff shaving recommendations.
- **AWS X-Ray & CloudWatch Ops Dashboard**: `Tracing: Active` on all Lambda functions plus `GridWatchOpsDashboard` monitoring Lambda, API Gateway, DynamoDB and Compactor health.
- **Sunlit Daylight SaaS UI + Interactive Mouse Spotlight**: Warm cream and forest-green sunlit palette (`#f7f6f2`, `#ffffff`, `#0f2419`, `#059669`, `#f59e0b`) with `CursorSpotlight`, radial card sheen, **Ask GridWatch** live executive advisor, **CFO Monthly Utility Bill Waterfall**, **Live AWS System Health Popover** and **CFO / Finance**, **Facility Ops** and **Cloud Architect** role switcher.
- **12/12 CI Fitness Gate + 45 Pytest + Vitest + Live AWS E2E Suite**: Automated verification across `scripts/wa_fitness_check.py`, `tests/`, `frontend/src/__tests__/` and `scripts/e2e_live_test.py`.

## Flagship v4 Capabilities

- **24-Hour Sun-Arc 3D Digital Twin**: Interactive dark-industrial Three.js campus (`#0B1120`) with 24-hour sun-arc scrubber, Play/Pause cycle, Solar Canopy parking carport, BESS Battery Storage Hub with live charge bar, toggleable 3D labels, fault-injection simulator and side-by-side building comparison.
- **12x24 Energy Waste and Solar Offset Heatmap (`GET /api/heatmap`)**: Interactive 12-building by 24-hour matrix isolating after-hours HVAC waste, hourly waste cost and solar generation offset.
- **Dual-Carbon ESG Boardroom Studio (`GET /api/esg-brief`)**: Combines campus Scope 2 decarbonization metrics with cloud carbon avoidance at 10K, 100K and 1M monthly queries, plus a one-click light-mode Print / Save PDF Executive Brief.
- **60-Second Guided Judge Tour**: Interactive 4-step tour directly in the top navigation bar.
- **Zero Open Findings (`0 Critical / 0 High / 0 Medium / 0 Low`)**: Closes `F-13` via EventBridge `rate(5 minutes)` cache pre-warmer, adds CloudFront `ResponseHeadersPolicy` (`HSTS`, `nosniff`, `DENY`, `Referrer-Policy`) plus S3 `aws:SecureTransport` deny policies and expands `scripts/wa_fitness_check.py` to 10 automated checks with 25 passing `pytest` tests.

## Enterprise v3 Capabilities

- **Live In-Browser AWS Duel (`GET /api/duel/{building_id}`)**: Trigger a real-time side-by-side comparison of **v1 Legacy Raw JSON** (`243.37 MB` scan) vs **v2 Cold Parquet** (`1.25 MB` scan, `-99.49%` single-query / `-99.83%` vs 3-query v1 baseline) vs **v2 Warm DynamoDB Cache** (`0.00 MB`, `4 ms`) directly from the UI.
- **Automated Well-Architected CI Fitness Gate (`scripts/wa_fitness_check.py` + GitHub Actions)**: Fails builds on any regression across `arm64` Graviton Lambda, `ParquetHiveSerDe`, Athena Partition Projection, S3 Glacier IR lifecycle, API Gateway throttling, cost-allocation tags, DynamoDB cache or benchmark scan thresholds.
- **Empirical AWS Graviton ARM64 Power-Tuning (`scripts/power_tune.py`)**: Benchmarked live `gridwatch-api-handler` across `256` to `1792` MB (`512 MB` verified optimal in `benchmarks/power_tuning.json`).
- **Nightly Parquet Compaction & CloudWatch Alarms**: EventBridge `rate(1 day)` compactor Lambda (`backend/compactor.py`) plus 3 CloudWatch Alarms (`P95 Duration`, `Lambda Errors`, `API 5xx`) wired to SNS.
- **Interactive 3D Solar Campus & Fault Injection**: Sunlit Three.js campus with central Solar Substation and Battery Hub, camera presets, 4 live fault-injection scenarios with instant Engineering Action Plans, side-by-side building comparison and one-click Executive PDF Print Brief.

## Official AWS Well-Architected Review Progression (73 / 73 Live BPs)

> **Prompt used**: `Use the aws-well-architected-review skill of Agent Toolkit to review this project. Scope: Sustainability, Cost Optimization and Performance Efficiency pillars.`

- **Live Corpus Provenance**: `73 / 73` in-scope Best Practice pages read live from `https://docs.aws.amazon.com/wellarchitected/latest/framework/toc-contents.json` (`Last-Modified: Fri, 27 Nov 2026 11:13:23 GMT`, `ETag: "eIC0bzkeLkDmn4Xrko29Ond/l1c="`, November 2026 framework update).

| Metric | v1-baseline | v2-well-architected | v3-enterprise-guardrails | v4-flagship-product | v5-production-complete |
| --- | --- | --- | --- | --- | --- |
| Overall Maturity Score | **2.3 / 5** | **4.4 / 5** | **4.8 / 5** | **4.9 / 5** | **5.0 / 5** |
| Sustainability | 2.0 / 5 | 4.5 / 5 | 4.9 / 5 | 5.0 / 5 | **5.0 / 5** |
| Cost Optimization | 2.3 / 5 | 4.3 / 5 | 4.7 / 5 | 4.9 / 5 | **4.9 / 5** |
| Performance Efficiency | 2.5 / 5 | 4.5 / 5 | 4.8 / 5 | 4.9 / 5 | **5.0 / 5** |
| High-Risk Findings | 5 (`F-01` to `F-05`) | 0 | 0 | 0 | **0** |
| Medium / Low Findings | 5 Med / 3 Low | 2 Med / 2 Low | 0 Med / 1 Low | 0 Med / 0 Low | **0 Med / 0 Low** |

## Before vs After Benchmark (5 Runs Each, Live AWS)

| Endpoint & Mode | Data Scanned (MB) | Athena Engine (ms) | Wall Latency (ms) | Est. Cost / Req | Est. CO2 (g) |
| --- | --- | --- | --- | --- | --- |
| `/api/overview` (v1 Raw JSON) | 730.10 MB | 2,832.2 ms | 5,668.88 ms | $0.003481 | 0.2416 g |
| `/api/overview` (v3 Cold Parquet) | 9.46 MB (-98.70%) | 2,052.4 ms (-27.53%) | 3,627.26 ms (-36.01%) | $0.000045 (-98.71%) | 0.0837 g (-65.36%) |
| `/api/overview` (v3 Warm Cache) | 0.00 MB (-100.0%) | 5.0 ms (-99.82%) | 1,001.90 ms (-82.33%) | $0.000000 (-100.0%) | 0.0002 g (-99.92%) |
| `/api/buildings/BLDG-01/telemetry` (v1 Raw JSON) | 730.10 MB | 2,731.4 ms | 5,298.91 ms | $0.003481 | 0.2376 g |
| `/api/buildings/BLDG-01/telemetry` (v3 Cold Parquet) | 1.25 MB (-99.83%) | 795.4 ms (-70.88%) | 2,068.32 ms (-60.97%) | $0.000006 (-99.83%) | 0.0320 g (-86.53%) |
| `/api/buildings/BLDG-01/telemetry` (v3 Warm Cache) | 0.00 MB (-100.0%) | 4.0 ms (-99.85%) | 714.86 ms (-86.51%) | $0.000000 (-100.0%) | 0.0002 g (-99.92%) |

Reproduce locally:

```bash
python scripts/wa_fitness_check.py
pytest -v tests/
python scripts/demo_proof.py
```

## Cross-Pillar Trade-offs

1. **Performance Efficiency vs Cost Optimization**: DynamoDB TTL caching (`300s`) introduces minimal on-demand read/write cost while eliminating up to 100% of repeat Athena scan charges and dropping engine latency by 99.85%.
2. **Sustainability vs Operational Simplicity**: Partitioned Snappy Parquet with Glue Partition Projection requires structured `building_id` and `date_str` prefixes via the nightly compactor, trading off schema-less JSON dumps for an 88.98% storage reduction and 99.83% scan drop.
3. **Cost Optimization vs Burst Availability**: API Gateway throttling (`20 req/s`, burst `50`) protects Athena from runaway scan charges during spikes.
