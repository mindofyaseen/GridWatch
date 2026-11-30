# GridWatch

GridWatch is a production-grade Solar and Smart-Building Energy Waste Detector SaaS built on AWS for commercial buildings and solar microgrids.

## Live Deployment

- **3D Web Command Center (CloudFront)**: https://d1669xqhgwkqrb.cloudfront.net
- **Backend REST API (API Gateway)**: https://bfg22w2rq1.execute-api.us-east-1.amazonaws.com
- **Interactive Cold vs Warm Mode**: Append `?nocache=true` (or click **Run Cold Parquet** in the UI) to bypass the DynamoDB cache and inspect live partitioned Parquet Athena scans.

## Architecture Overview

- `infra/`: AWS SAM template provisioning S3 buckets (with Glacier Instant Retrieval lifecycle policies), AWS Glue Database and partitioned Snappy Parquet Table with **Athena Partition Projection**, Amazon Athena Workgroup, **DynamoDB TTL Query Cache** (`gridwatch-query-cache`), throttled API Gateway HTTP API (`20 req/s`, burst `50`), **AWS Graviton ARM64** Python 3.12 Lambda (`gridwatch-api-handler`) and CloudFront distribution with Origin Access Control.
- `backend/`: Consolidated single-query `GROUPING SETS` Athena SQL with partition pruning (`building_id` and `date_str`) and DynamoDB 300-second TTL caching.
- `data-gen/`: Smart-meter telemetry generator producing 90 days of 5-minute interval data for 12 commercial buildings and solar microgrids (`243.37 MB` raw JSON in `v1-baseline`, pruned and compacted to `26.81 MB` Snappy Parquet across `1,080` partitions in `v2-well-architected`).
- `frontend/`: React, Vite, Tailwind CSS and Three.js / React Three Fiber 3D energy command center UI with live Cloud Query Cost & Carbon Meter.
- `scripts/benchmark.py`: Reproducible live API benchmark generating `benchmarks/baseline.json`, `benchmarks/after.json` and `benchmarks/comparison.json`.

## Before vs After Benchmark (5 Runs Each, Live AWS)

| Endpoint & Mode | Data Scanned (MB) | Athena Engine (ms) | Wall Latency (ms) | Est. Cost / Req | Est. CO2 (g) |
| --- | --- | --- | --- | --- | --- |
| `/api/overview` (v1 Raw JSON) | 730.10 MB | 2,832.2 ms | 5,668.88 ms | $0.003481 | 0.2416 g |
| `/api/overview` (v2 Cold Parquet) | 9.46 MB (-98.70%) | 2,343.4 ms (-17.26%) | 4,550.79 ms (-19.72%) | $0.000045 (-98.71%) | 0.0954 g (-60.51%) |
| `/api/overview` (v2 Warm Cache) | 0.00 MB (-100.0%) | 5.2 ms (-99.82%) | 1,215.43 ms (-78.56%) | $0.000000 (-100.0%) | 0.0002 g (-99.92%) |
| `/api/buildings/BLDG-01/telemetry` (v1 Raw JSON) | 730.10 MB | 2,731.4 ms | 5,298.91 ms | $0.003481 | 0.2376 g |
| `/api/buildings/BLDG-01/telemetry` (v2 Cold Parquet) | 1.25 MB (-99.83%) | 873.4 ms (-68.02%) | 2,394.74 ms (-54.81%) | $0.000006 (-99.83%) | 0.0352 g (-85.19%) |
| `/api/buildings/BLDG-01/telemetry` (v2 Warm Cache) | 0.00 MB (-100.0%) | 4.8 ms (-99.82%) | 824.97 ms (-84.43%) | $0.000000 (-100.0%) | 0.0002 g (-99.92%) |

## AWS Well-Architected Review (Before vs After)

Evaluated with the official AWS Agent Toolkit `aws-well-architected-review` skill across **Sustainability**, **Cost Optimization** and **Performance Efficiency** (`73 / 73` live BPs read):

| Metric | v1-baseline | v2-well-architected |
| --- | --- | --- |
| Overall Maturity Score | **2.3 / 5** | **4.4 / 5** |
| Sustainability | 2.0 / 5 | 4.5 / 5 |
| Cost Optimization | 2.3 / 5 | 4.3 / 5 |
| Performance Efficiency | 2.5 / 5 | 4.5 / 5 |
| High-Risk Findings | 5 (`F-01` to `F-05`) | 0 |
| Medium-Risk Findings | 5 | 2 (`F-07`, `F-10`) |

## Cross-Pillar Trade-offs

1. **Performance Efficiency vs Cost Optimization**: Adding DynamoDB TTL caching introduces minimal pay-per-request storage and read/write units while eliminating up to 100% of repeat Athena scan costs and dropping engine latency by 99.82%.
2. **Sustainability vs Operational Simplicity**: Partitioned Snappy Parquet with Glue Partition Projection requires structured ingestion (`building_id` and `date_str` keys) instead of raw JSON dumps, in exchange for an 88.98% S3 storage reduction and 98.70% to 99.83% lower Athena scan volume.
3. **Cost Optimization vs Burst Availability**: Enforcing API Gateway throttling (`20 req/s`, burst `50`) protects Athena from runaway scan charges during traffic spikes, trading off unthrottled burst concurrency for predictable spend.
