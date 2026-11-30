# ADR-001: Hive-Partitioned Snappy Parquet with Glue Partition Projection

**Status:** Accepted  
**Date:** 2026-11-30  
**Well-Architected Pillars:** Sustainability (`SUS04-BP02`), Performance Efficiency (`PERF03-BP04`), Cost Optimization (`COST03-BP03`)

## Context

In the `v1-baseline` release, GridWatch stored 90 days of 5-minute smart-meter telemetry across 12 commercial buildings as `243.37 MB` of uncompressed, unpartitioned JSON in S3 (`smart_meter_telemetry_legacy_json`). Every `/api/overview` or `/api/buildings/{id}/telemetry` request triggered 3 synchronous full-bucket Amazon Athena scans, scanning `730.10 MB` per UI click.

## Decision

1. Convert telemetry storage to Snappy-compressed Apache Parquet partitioned by `building_id` and `date_str` (`1,080` partitions) in `infra/template.yaml` (`GridWatchGlueTable`).
2. Enable **Athena Partition Projection** (`projection.enabled: "true"`) with `enum` projection for `building_id` (`BLDG-01` through `BLDG-12`) and `date` projection for `date_str`, eliminating `MSCK REPAIR TABLE` and Glue catalog partition listing overhead.
3. Consolidate multi-query handlers into a single `GROUP BY GROUPING SETS` SQL query with `building_id` and `date_str` predicate pruning.
4. Automate daily compaction of newly ingested `landing/` JSON files into Snappy Parquet via `GridWatchCompactorFunction` (`backend/compactor.py`) and transition cold objects to `GLACIER_IR` via S3 `LifecycleConfiguration`.

## Measured Impact

- **Cold Building Query Scan:** `730.10 MB` to `1.25 MB` (`-99.83%` scan reduction).
- **Cold Overview Query Scan:** `730.10 MB` to `9.46 MB` (`-98.70%` scan reduction).
- **S3 Storage Footprint:** `243.37 MB` to `26.81 MB` (`-88.98%` storage reduction).

## Cross-Pillar Trade-offs

- **Operational Complexity vs Cost and Sustainability:** Partitioned Snappy Parquet requires strict `building_id` and `date_str` prefix structure plus a nightly EventBridge compactor (`COST10-BP01`), trading schema-less JSON simplicity for an `88.98%` storage drop and `99.83%` compute scan reduction.
