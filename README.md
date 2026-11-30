# GridWatch

GridWatch is a production-grade Solar and Smart-Building Energy Waste Detector SaaS built on AWS for commercial buildings and solar microgrids.

## Architecture (Phase 1 Baseline)

- `infra/`: AWS SAM template provisioning S3 buckets, AWS Glue Database and Table, Amazon Athena Workgroup, API Gateway HTTP API, AWS Lambda and CloudFront distribution.
- `backend/`: Python 3.12 AWS Lambda handler serving `/api/overview`, `/api/buildings/{id}/telemetry` and `/api/query-metrics` via Amazon Athena.
- `data-gen/`: Smart-meter telemetry generator producing 90 days of 5-minute interval raw JSON logs for 12 commercial buildings and solar microgrids.
- `frontend/`: React, Vite, Tailwind CSS and Three.js / React Three Fiber 3D energy command center UI.
- `scripts/benchmark.py`: Live endpoint benchmark script generating `benchmarks/baseline.json`.
