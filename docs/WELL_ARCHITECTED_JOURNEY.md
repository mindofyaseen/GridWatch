# GridWatch Well-Architected Journey (`v1` to `v5`)

GridWatch evolved through five measured AWS Well-Architected Review iterations using the official **AWS Agent Toolkit `aws-well-architected-review` skill** against the live AWS Well-Architected Framework corpus.

## Review Scope & Live Corpus Provenance

- **Prompt Used:** `Use the aws-well-architected-review skill of Agent Toolkit to review this project. Scope: Sustainability, Cost Optimization and Performance Efficiency pillars.`
- **Live Corpus Source:** `https://docs.aws.amazon.com/wellarchitected/latest/framework/toc-contents.json` (`73 / 73` Best Practices evaluated live across Sustainability, Cost Optimization and Performance Efficiency, plus Operational Excellence and Security guardrails).
- **Full Code Evolution (`v1` to `v5`):** https://github.com/mindofyaseen/GridWatch/compare/v1-baseline...v5-production-complete

## Maturity Progression

| Release Tag | Overall Score | Sustainability | Cost Optimization | Performance Efficiency | Open Findings (C/H/M/L) | Key Engineering Milestone |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `v1-baseline` | 2.3 / 5 | 2.0 / 5 | 2.3 / 5 | 2.5 / 5 | 0 / 5 / 5 / 3 | Raw 243.37 MB JSON, 730.10 MB Athena scan per click, `x86_64` |
| `v2-well-architected` | 4.4 / 5 | 4.5 / 5 | 4.3 / 5 | 4.5 / 5 | 0 / 0 / 2 / 2 | Snappy Parquet (`-99.83%`), Partition Projection, DynamoDB TTL cache, `arm64`, S3 Glacier IR, API throttling |
| `v3-enterprise-guardrails` | 4.8 / 5 | 4.9 / 5 | 4.7 / 5 | 4.8 / 5 | 0 / 0 / 0 / 1 | `512 MB` Graviton power tuning, nightly compactor, CloudWatch alarms, Live AWS Duel, 7-check CI gate |
| `v4-flagship-product` | 4.9 / 5 | 5.0 / 5 | 4.9 / 5 | 4.9 / 5 | 0 / 0 / 0 / 0 | EventBridge 5m cache pre-warmer (`F-13` closed), CloudFront security headers + S3 TLS (`SEC08/SEC09`), 10-check CI gate |
| `v5-production-complete` | **5.0 / 5** | **5.0 / 5** | **4.9 / 5** | **5.0 / 5** | **0 / 0 / 0 / 0** | Persistent DynamoDB Rules & Work Orders, Live Ingest, 7-Day BESS Forecast, AWS X-Ray, CloudWatch Ops Dashboard, 12-check CI gate |

## Architecture Decision Records (ADRs)

- [ADR-001: Hive-Partitioned Snappy Parquet with Glue Partition Projection](adr/ADR-001-parquet-partition-projection.md)
- [ADR-002: DynamoDB 300s TTL Query Cache and EventBridge Pre-Warmer](adr/ADR-002-dynamodb-ttl-cache-and-prewarmer.md)
- [ADR-003: AWS Graviton ARM64 Lambda and Empirical Power Tuning](adr/ADR-003-graviton-arm64-power-tuning.md)
- [ADR-004: Automated Well-Architected CI Architecture Fitness Gate](adr/ADR-004-ci-well-architected-fitness-gate.md)
