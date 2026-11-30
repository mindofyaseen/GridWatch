# GridWatch

GridWatch is a production-grade Solar and Smart-Building Energy Waste Detector SaaS built on AWS for commercial buildings and solar microgrids.

## Live Links & Diff

- **Live 3D Web App (CloudFront)**: https://d1669xqhgwkqrb.cloudfront.net
- **Backend API (API Gateway)**: https://bfg22w2rq1.execute-api.us-east-1.amazonaws.com
- **Before vs After Code Diff**: https://github.com/mindofyaseen/GridWatch/compare/v1-baseline...v2-well-architected
- **Interactive Cold vs Warm Mode**: Append `?nocache=true` (or click **Cold Parquet (?nocache=true)** in the Cloud Proof panel) to bypass the DynamoDB TTL cache and execute a live partitioned Parquet scan in Amazon Athena.

## Official AWS Well-Architected Review Audit

GridWatch was audited using the official AWS Agent Toolkit `aws-well-architected-review` skill:

> **Prompt used**: `Use the aws-well-architected-review skill of Agent Toolkit to review this project. Scope: Sustainability, Cost Optimization and Performance Efficiency pillars.`

- **Live Corpus Provenance**: `73 / 73` in-scope Best Practice pages read live from `https://docs.aws.amazon.com/wellarchitected/latest/framework/toc-contents.json` (`Last-Modified: Fri, 27 Nov 2026 11:13:23 GMT`, `ETag: "eIC0bzkeLkDmn4Xrko29Ond/l1c="`, reflecting the November 2026 Cloud Foundations and Cloud Workloads framework update across 261 total BPs).
- **Coverage**: `19 / 19` capabilities assessed across Sustainability (`14` BPs), Cost Optimization (`33` BPs) and Performance Efficiency (`26` BPs).

### Well-Architected Scorecard (1st Run vs 2nd Run)

| Metric | v1-baseline | v2-well-architected |
| --- | --- | --- |
| Overall Maturity Score | **2.3 / 5** | **4.4 / 5** |
| Sustainability | 2.0 / 5 | 4.5 / 5 |
| Cost Optimization | 2.3 / 5 | 4.3 / 5 |
| Performance Efficiency | 2.5 / 5 | 4.5 / 5 |
| High-Risk Findings | 5 (`F-01` to `F-05`) | **0** |
| Medium-Risk Findings | 5 | 2 (`F-07`, `F-10`) |

All 5 High-risk findings (`F-01` through `F-05`) plus `F-06` and `F-08` moved to **Implemented**:
- `F-01` (`SUS04-BP02`, `PERF03-BP04`): Raw JSON converted to Snappy-compressed **Apache Parquet** partitioned by `building_id` and `date_str` with **Athena Partition Projection**.
- `F-02` (`PERF03-BP05`, `SUS02-BP03`): 3 sequential Athena queries consolidated into 1 `GROUPING SETS` query with **DynamoDB TTL caching** (`300s` TTL, `?nocache=true` bypass).
- `F-03` (`SUS04-BP01`): 8 unqueried verbose metadata fields pruned before Parquet compaction (`243.37 MB` to `26.81 MB`, `-88.98%`).
- `F-04` (`COST03-BP03`): S3 `LifecycleConfiguration` transitions raw JSON to `GLACIER_IR` at 30 days (expires at 90 days) and Parquet to `GLACIER_IR` at 90 days.
- `F-05` (`COST08-BP02`): API Gateway `DefaultRouteSettings` enforces `ThrottlingRateLimit: 20` and `ThrottlingBurstLimit: 50`.
- `F-06` (`SUS03-BP04`, `PERF02-BP01`): Lambda migrated from `x86_64` to **AWS Graviton ARM64**.
- `F-08` (`COST02-BP01`): Consistent `Project`, `Environment` and `CostCenter` cost-allocation tags applied across core resources.

## Before vs After Benchmark (5 Runs Each, Live AWS)

| Endpoint & Mode | Data Scanned (MB) | Athena Engine (ms) | Wall Latency (ms) | Est. Cost / Req | Est. CO2 (g) |
| --- | --- | --- | --- | --- | --- |
| `/api/overview` (v1 Raw JSON) | 730.10 MB | 2,832.2 ms | 5,668.88 ms | $0.003481 | 0.2416 g |
| `/api/overview` (v2 Cold Parquet) | 9.46 MB (-98.70%) | 2,343.4 ms (-17.26%) | 4,550.79 ms (-19.72%) | $0.000045 (-98.71%) | 0.0954 g (-60.51%) |
| `/api/overview` (v2 Warm Cache) | 0.00 MB (-100.0%) | 5.2 ms (-99.82%) | 1,215.43 ms (-78.56%) | $0.000000 (-100.0%) | 0.0002 g (-99.92%) |
| `/api/buildings/BLDG-01/telemetry` (v1 Raw JSON) | 730.10 MB | 2,731.4 ms | 5,298.91 ms | $0.003481 | 0.2376 g |
| `/api/buildings/BLDG-01/telemetry` (v2 Cold Parquet) | 1.25 MB (-99.83%) | 873.4 ms (-68.02%) | 2,394.74 ms (-54.81%) | $0.000006 (-99.83%) | 0.0352 g (-85.19%) |
| `/api/buildings/BLDG-01/telemetry` (v2 Warm Cache) | 0.00 MB (-100.0%) | 4.8 ms (-99.82%) | 824.97 ms (-84.43%) | $0.000000 (-100.0%) | 0.0002 g (-99.92%) |

Reproduce the live proof anytime:

```bash
python scripts/demo_proof.py
```

## Architecture & Repository Structure

- `infra/template.yaml`: AWS SAM template (S3 with lifecycle rules, Glue Partition Projection table, Athena Workgroup, DynamoDB TTL cache, throttled HTTP API, Graviton ARM64 Lambda and CloudFront OAC).
- `backend/app.py`: Python 3.12 Lambda API (`/api/overview`, `/api/buildings/{id}/telemetry`, `/api/query-metrics`).
- `data-gen/`: 90-day 5-minute interval smart-meter generator (`generate_telemetry.py`) and Snappy Parquet partition builder (`generate_parquet.py`).
- `frontend/`: Sunlit Solar Daylight React + Vite + Tailwind + Three.js 3D campus digital twin, live Energy Flow hub, ROI simulator and Facility Action Queue.
- `scripts/`: `benchmark.py` (5-run reproducible harness) and `demo_proof.py` (live terminal proof).

## Cross-Pillar Trade-offs

1. **Performance Efficiency vs Cost Optimization**: Adding DynamoDB TTL caching introduces negligible on-demand storage and read/write cost while eliminating up to 100% of repeat Athena scan charges and dropping engine latency by 99.82%.
2. **Sustainability vs Operational Simplicity**: Partitioned Snappy Parquet with Glue Partition Projection requires structured `building_id` and `date_str` key paths at ingestion instead of raw JSON dumps, in exchange for an 88.98% S3 storage reduction and 98.70% to 99.83% lower Athena scan volume.
3. **Cost Optimization vs Burst Availability**: API Gateway throttling (`20 req/s`, burst `50`) protects Athena from runaway scan bills during traffic spikes, trading off unthrottled burst concurrency for predictable spend.
