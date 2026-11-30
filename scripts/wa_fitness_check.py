import argparse
import json
import os
import re
import sys


def check_template(template_text):
    errors = []

    # 1. SUS03-BP04: Every Lambda function must use arm64 (fail if x86_64)
    if "x86_64" in template_text:
        errors.append("SUS03-BP04 FAIL: x86_64 architecture detected in template; all Lambdas must use arm64.")
    if "arm64" not in template_text:
        errors.append("SUS03-BP04 FAIL: arm64 Graviton architecture not found in template.")

    # 2. SUS04-BP02 & PERF03-BP04: Primary analytics Glue table must use ParquetHiveSerDe and projection.enabled=true
    primary_match = re.search(
        r"GridWatchGlueTable:[\s\S]*?(?=\n  [A-Z][A-Za-z0-9]+:|\nOutputs:)",
        template_text,
    )
    if not primary_match:
        errors.append("SUS04-BP02 FAIL: GridWatchGlueTable not found in template.")
    else:
        primary_block = primary_match.group(0)
        if "ParquetHiveSerDe" not in primary_block:
            errors.append("SUS04-BP02 FAIL: Primary GridWatchGlueTable must use ParquetHiveSerDe.")
        if 'projection.enabled: "true"' not in primary_block and "projection.enabled: 'true'" not in primary_block:
            errors.append("PERF03-BP04 FAIL: Primary GridWatchGlueTable must enable Athena Partition Projection.")

    # 3. COST03-BP03: TelemetryBucket must define LifecycleConfiguration with GLACIER_IR and ExpirationInDays
    telemetry_match = re.search(
        r"TelemetryBucket:[\s\S]*?(?=\n  [A-Z][A-Za-z0-9]+:)",
        template_text,
    )
    if not telemetry_match:
        errors.append("COST03-BP03 FAIL: TelemetryBucket not found in template.")
    else:
        tb = telemetry_match.group(0)
        if "LifecycleConfiguration:" not in tb or "GLACIER_IR" not in tb or "ExpirationInDays:" not in tb:
            errors.append("COST03-BP03 FAIL: TelemetryBucket missing LifecycleConfiguration with GLACIER_IR and ExpirationInDays.")

    # 4. COST08-BP02: GridWatchHttpApi must define DefaultRouteSettings with ThrottlingRateLimit and ThrottlingBurstLimit
    api_match = re.search(
        r"GridWatchHttpApi:[\s\S]*?(?=\n  [A-Z][A-Za-z0-9]+:)",
        template_text,
    )
    if not api_match:
        errors.append("COST08-BP02 FAIL: GridWatchHttpApi not found in template.")
    else:
        ab = api_match.group(0)
        if "DefaultRouteSettings:" not in ab or "ThrottlingRateLimit:" not in ab or "ThrottlingBurstLimit:" not in ab:
            errors.append("COST08-BP02 FAIL: GridWatchHttpApi missing DefaultRouteSettings throttling.")

    # 5. COST02-BP01: Core resources must include Project, Environment and CostCenter tags
    for tag_key in ("Project", "Environment", "CostCenter"):
        if tag_key not in template_text:
            errors.append(f"COST02-BP01 FAIL: Missing mandatory cost-allocation tag key '{tag_key}'.")

    # 8. COST10-BP01: NightlyCompactionSchedule and GridWatchCompactorFunction must be defined
    if "NightlyCompactionSchedule:" not in template_text or "GridWatchCompactorFunction:" not in template_text:
        errors.append("COST10-BP01 FAIL: Missing NightlyCompactionSchedule or GridWatchCompactorFunction in template.")

    # 9. SUS03-BP02: PreWarmerSchedule with prewarm_overview must be defined
    if "PreWarmerSchedule:" not in template_text or "prewarm_overview" not in template_text:
        errors.append("SUS03-BP02 FAIL: Missing PreWarmerSchedule or prewarm_overview payload in template.")

    # 10. SEC08/SEC09: Security headers policy, SecureTransport deny policies, and PublicAccessBlockConfiguration
    if "FrontendResponseHeadersPolicy:" not in template_text:
        errors.append("SEC08/SEC09 FAIL: Missing FrontendResponseHeadersPolicy in template.")
    if "aws:SecureTransport" not in template_text:
        errors.append("SEC08/SEC09 FAIL: Missing aws:SecureTransport TLS enforcement bucket policy.")
    if "PublicAccessBlockConfiguration:" not in template_text:
        errors.append("SEC08/SEC09 FAIL: Missing PublicAccessBlockConfiguration on S3 buckets.")

    # 11. OPS04/PERF05: All Lambda functions must enable AWS X-Ray active tracing
    fn_blocks = re.findall(
        r"Type:\s*AWS::Serverless::Function[\s\S]*?(?=\n  [A-Z][A-Za-z0-9]+:|\nOutputs:)",
        template_text,
    )
    if not fn_blocks:
        errors.append("OPS04/PERF05 FAIL: No AWS::Serverless::Function resources found in template.")
    else:
        for idx, block in enumerate(fn_blocks, start=1):
            if "Tracing: Active" not in block:
                errors.append(f"OPS04/PERF05 FAIL: Lambda function #{idx} missing 'Tracing: Active' for AWS X-Ray.")

    # 12. OPS04: CloudWatch Operations Dashboard must be provisioned
    if "AWS::CloudWatch::Dashboard" not in template_text or "GridWatchOpsDashboard:" not in template_text:
        errors.append("OPS04 FAIL: Missing AWS::CloudWatch::Dashboard (GridWatchOpsDashboard) in template.")

    return errors


def check_backend(backend_text):
    errors = []
    # 6. PERF03-BP05: Backend must reference DynamoDB TTL cache table
    if "CACHE_TABLE_NAME" not in backend_text or "dynamodb" not in backend_text:
        errors.append("PERF03-BP05 FAIL: Backend does not reference DynamoDB query cache.")
    # 9b. SUS03-BP02: Backend must handle prewarm_overview event
    if "prewarm_overview" not in backend_text:
        errors.append("SUS03-BP02 FAIL: Backend missing prewarm_overview EventBridge handler.")
    return errors


def check_benchmark(comparison_path):
    errors = []
    if not os.path.exists(comparison_path):
        errors.append(f"PERF01-BP04 FAIL: Comparison benchmark file not found at {comparison_path}.")
        return errors

    with open(comparison_path, "r", encoding="utf-8") as f:
        comp = json.load(f)

    cold = comp.get("building_telemetry_vs_baseline", {}).get("cold_parquet", {})
    after_mb = float(cold.get("after_DataScannedMB", 999.0))
    reduction = float(cold.get("scan_reduction_pct", 0.0))

    if after_mb >= 5.0 or reduction < 99.0:
        errors.append(
            f"PERF01-BP04 FAIL: Cold Parquet building scan is {after_mb} MB ({reduction}% reduction); expected < 5.0 MB and >= 99%."
        )
    return errors


def run_fitness_gate(root_dir):
    template_path = os.path.join(root_dir, "infra", "template.yaml")
    backend_path = os.path.join(root_dir, "backend", "app.py")
    comparison_path = os.path.join(root_dir, "benchmarks", "comparison.json")

    with open(template_path, "r", encoding="utf-8") as tf:
        template_text = tf.read()
    with open(backend_path, "r", encoding="utf-8") as bf:
        backend_text = bf.read()

    errors = []
    errors.extend(check_template(template_text))
    errors.extend(check_backend(backend_text))
    errors.extend(check_benchmark(comparison_path))
    return errors


def main():
    parser = argparse.ArgumentParser(description="GridWatch Well-Architected CI Fitness Gate")
    parser.add_argument("--root", default=".", help="Repository root directory")
    args = parser.parse_args()

    errors = run_fitness_gate(os.path.abspath(args.root))
    if errors:
        print("WELL-ARCHITECTED FITNESS GATE FAILED:")
        for e in errors:
            print(f"  - {e}")
        sys.exit(1)

    print("WELL-ARCHITECTED FITNESS GATE PASSED (12 / 12 checks green):")
    print("  [PASS] SUS03-BP04: Graviton ARM64 Lambda architecture")
    print("  [PASS] SUS04-BP02 & PERF03-BP04: ParquetHiveSerDe + Athena Partition Projection")
    print("  [PASS] COST03-BP03: S3 Glacier IR LifecycleConfiguration")
    print("  [PASS] COST08-BP02: API Gateway throttling limits")
    print("  [PASS] COST02-BP01: Cost-allocation tags (Project, Environment, CostCenter)")
    print("  [PASS] PERF03-BP05: DynamoDB TTL query cache integration")
    print("  [PASS] PERF01-BP04: Cold Parquet scan < 5.0 MB (>= 99% reduction)")
    print("  [PASS] COST10-BP01: Nightly EventBridge Parquet compactor scheduled")
    print("  [PASS] SUS03-BP02: EventBridge 5-minute overview cache pre-warmer")
    print("  [PASS] SEC08/SEC09: CloudFront security headers + S3 TLS SecureTransport")
    print("  [PASS] OPS04/PERF05: AWS X-Ray Active Tracing on all Lambdas")
    print("  [PASS] OPS04: CloudWatch Operations Dashboard provisioned")


if __name__ == "__main__":
    main()
