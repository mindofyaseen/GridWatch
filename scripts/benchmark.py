import argparse
import json
import os
import statistics
import time
import urllib.error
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

        runs.append({
            "run": i + 1,
            "http_status": status,
            "wall_latency_ms": wall_ms,
            "DataScannedInBytes": scanned_bytes,
            "DataScannedMB": round(scanned_bytes / (1024 * 1024), 2),
            "EngineExecutionTimeInMillis": engine_ms,
            "EstimatedQueryCostUSD": cost_usd,
            "EstimatedCO2Grams": co2_g,
        })
        print(
            f"[{name}] Run {i + 1}/{iterations}: HTTP {status} | "
            f"Scanned={scanned_bytes / (1024 * 1024):.2f} MB | "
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
        "avg_DataScannedMB": round(avg_scanned / (1024 * 1024), 2),
        "avg_EngineExecutionTimeInMillis": avg_engine_ms,
        "avg_wall_latency_ms": avg_wall_ms,
        "avg_EstimatedQueryCostUSD": avg_cost,
        "avg_EstimatedCO2Grams": avg_co2,
        "http_statuses": [r["http_status"] for r in runs],
        "runs": runs,
    }


def main():
    parser = argparse.ArgumentParser(description="Benchmark live GridWatch API endpoints")
    parser.add_argument("--api-url", required=True, help="Base API Gateway URL")
    parser.add_argument("--building-id", default="BLDG-01", help="Building ID for telemetry benchmark")
    parser.add_argument("--iterations", type=int, default=5, help="Number of calls per endpoint")
    parser.add_argument("--output", default="benchmarks/baseline.json", help="Output JSON report path")
    args = parser.parse_args()

    base = args.api_url.rstrip("/")
    overview_url = f"{base}/api/overview"
    building_url = f"{base}/api/buildings/{args.building_id}/telemetry"

    print(f"Running GridWatch live benchmark ({args.iterations} runs per endpoint)...")
    overview_stats = benchmark_endpoint("overview", overview_url, args.iterations)
    building_stats = benchmark_endpoint("building_telemetry", building_url, args.iterations)

    metrics_status, metrics_wall, metrics_body = call_endpoint(f"{base}/api/query-metrics")

    report = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "api_url": base,
        "building_id": args.building_id,
        "baseline_mode": "raw_uncompressed_unpartitioned_json",
        "endpoints": {
            "overview": overview_stats,
            "building_telemetry": building_stats,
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

    print(f"Saved baseline benchmark report to {args.output}")


if __name__ == "__main__":
    main()
