import argparse
import json
import os
import statistics
import time
import urllib.request
from datetime import datetime, timezone


def call_endpoint(url):
    start = time.perf_counter()
    req = urllib.request.Request(url, method="GET")
    with urllib.request.urlopen(req, timeout=90) as resp:
        status = resp.status
        body = json.loads(resp.read().decode("utf-8"))
    wall_ms = round((time.perf_counter() - start) * 1000.0, 2)
    return status, wall_ms, body


def benchmark_endpoint(name, url, iterations=5):
    runs = []
    for i in range(iterations):
        status, wall_ms, body = call_endpoint(url)
        qm = body.get("query_metrics", {})
        scanned_bytes = int(qm.get("DataScannedInBytes", 0))
        engine_ms = int(qm.get("EngineExecutionTimeInMillis", 0))
        cost_usd = float(qm.get("EstimatedQueryCostUSD", 0.0))
        co2_g = float(qm.get("EstimatedCO2Grams", 0.0))
        cache_status = qm.get("CacheStatus", "UNKNOWN")

        runs.append({
            "run": i + 1,
            "http_status": status,
            "cache_status": cache_status,
            "wall_latency_ms": wall_ms,
            "DataScannedInBytes": scanned_bytes,
            "DataScannedMB": round(scanned_bytes / (1024 * 1024), 4),
            "EngineExecutionTimeInMillis": engine_ms,
            "EstimatedQueryCostUSD": cost_usd,
            "EstimatedCO2Grams": co2_g,
        })
        print(
            f"[{name}] Run {i + 1}/{iterations} ({cache_status}): HTTP {status} | "
            f"Scanned={scanned_bytes / (1024 * 1024):.4f} MB | "
            f"Athena={engine_ms} ms | Wall={wall_ms} ms"
        )

    avg_scanned = round(statistics.mean(r["DataScannedInBytes"] for r in runs), 2)
    avg_engine_ms = round(statistics.mean(r["EngineExecutionTimeInMillis"] for r in runs), 2)
    avg_wall_ms = round(statistics.mean(r["wall_latency_ms"] for r in runs), 2)
    avg_cost = round(statistics.mean(r["EstimatedQueryCostUSD"] for r in runs), 6)
    avg_co2 = round(statistics.mean(r["EstimatedCO2Grams"] for r in runs), 4)

    return {
        "url": url,
        "iterations": iterations,
        "avg_DataScannedInBytes": avg_scanned,
        "avg_DataScannedMB": round(avg_scanned / (1024 * 1024), 4),
        "avg_EngineExecutionTimeInMillis": avg_engine_ms,
        "avg_wall_latency_ms": avg_wall_ms,
        "avg_EstimatedQueryCostUSD": avg_cost,
        "avg_EstimatedCO2Grams": avg_co2,
        "http_statuses": [r["http_status"] for r in runs],
        "runs": runs,
    }


def pct_reduction(before, after):
    if not before:
        return 0.0
    return round(((before - after) / before) * 100.0, 2)


def build_delta(before_stats, after_stats):
    return {
        "before_DataScannedMB": before_stats["avg_DataScannedMB"],
        "after_DataScannedMB": after_stats["avg_DataScannedMB"],
        "scan_reduction_pct": pct_reduction(
            before_stats["avg_DataScannedInBytes"], after_stats["avg_DataScannedInBytes"]
        ),
        "before_EngineExecutionTimeInMillis": before_stats["avg_EngineExecutionTimeInMillis"],
        "after_EngineExecutionTimeInMillis": after_stats["avg_EngineExecutionTimeInMillis"],
        "engine_latency_reduction_pct": pct_reduction(
            before_stats["avg_EngineExecutionTimeInMillis"],
            after_stats["avg_EngineExecutionTimeInMillis"],
        ),
        "before_wall_latency_ms": before_stats["avg_wall_latency_ms"],
        "after_wall_latency_ms": after_stats["avg_wall_latency_ms"],
        "wall_latency_reduction_pct": pct_reduction(
            before_stats["avg_wall_latency_ms"], after_stats["avg_wall_latency_ms"]
        ),
        "before_EstimatedQueryCostUSD": before_stats["avg_EstimatedQueryCostUSD"],
        "after_EstimatedQueryCostUSD": after_stats["avg_EstimatedQueryCostUSD"],
        "cost_reduction_pct": pct_reduction(
            before_stats["avg_EstimatedQueryCostUSD"], after_stats["avg_EstimatedQueryCostUSD"]
        ),
        "before_EstimatedCO2Grams": before_stats["avg_EstimatedCO2Grams"],
        "after_EstimatedCO2Grams": after_stats["avg_EstimatedCO2Grams"],
        "co2_reduction_pct": pct_reduction(
            before_stats["avg_EstimatedCO2Grams"], after_stats["avg_EstimatedCO2Grams"]
        ),
    }


def main():
    parser = argparse.ArgumentParser(description="Benchmark live GridWatch API endpoints")
    parser.add_argument("--api-url", required=True, help="Base API Gateway URL")
    parser.add_argument("--building-id", default="BLDG-01", help="Building ID for telemetry benchmark")
    parser.add_argument("--iterations", type=int, default=5, help="Number of calls per endpoint")
    parser.add_argument("--output", default="benchmarks/after.json", help="Output JSON report path")
    parser.add_argument("--baseline", default="benchmarks/baseline.json", help="Baseline JSON path for comparison")
    parser.add_argument("--comparison", default="benchmarks/comparison.json", help="Comparison output path")
    args = parser.parse_args()

    base = args.api_url.rstrip("/")
    overview_cold_url = f"{base}/api/overview?nocache=true"
    overview_warm_url = f"{base}/api/overview"
    building_cold_url = f"{base}/api/buildings/{args.building_id}/telemetry?nocache=true"
    building_warm_url = f"{base}/api/buildings/{args.building_id}/telemetry"

    print(f"Running GridWatch Well-Architected v2 benchmark ({args.iterations} runs per mode)...")
    overview_cold = benchmark_endpoint("overview_cold_parquet", overview_cold_url, args.iterations)
    overview_warm = benchmark_endpoint("overview_warm_cache", overview_warm_url, args.iterations)
    building_cold = benchmark_endpoint("building_cold_parquet", building_cold_url, args.iterations)
    building_warm = benchmark_endpoint("building_warm_cache", building_warm_url, args.iterations)

    metrics_status, metrics_wall, metrics_body = call_endpoint(f"{base}/api/query-metrics")

    report = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "api_url": base,
        "building_id": args.building_id,
        "architecture_mode": "partitioned_snappy_parquet_dynamodb_cache_arm64",
        "endpoints": {
            "overview_cold_parquet": overview_cold,
            "overview_warm_cache": overview_warm,
            "building_cold_parquet": building_cold,
            "building_warm_cache": building_warm,
            "query_metrics_check": {
                "http_status": metrics_status,
                "wall_latency_ms": metrics_wall,
                "last_recorded": metrics_body,
            },
        },
    }

    os.makedirs(os.path.dirname(args.output), exist_ok=True)
    with open(args.output, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    print(f"Saved v2 benchmark report to {args.output}")

    if args.baseline and os.path.exists(args.baseline):
        with open(args.baseline, "r", encoding="utf-8") as bf:
            baseline = json.load(bf)
        b_ep = baseline["endpoints"]
        comparison = {
            "generated_at_utc": datetime.now(timezone.utc).isoformat(),
            "overview_vs_baseline": {
                "cold_parquet": build_delta(b_ep["overview"], overview_cold),
                "warm_cache": build_delta(b_ep["overview"], overview_warm),
            },
            "building_telemetry_vs_baseline": {
                "cold_parquet": build_delta(b_ep["building_telemetry"], building_cold),
                "warm_cache": build_delta(b_ep["building_telemetry"], building_warm),
            },
        }
        with open(args.comparison, "w", encoding="utf-8") as cf:
            json.dump(comparison, cf, indent=2)
        print(f"Saved comparison report to {args.comparison}")


if __name__ == "__main__":
    main()
