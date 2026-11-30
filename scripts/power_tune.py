import argparse
import json
import os
import re
import statistics
import time
from datetime import datetime, timezone
import boto3

ARM64_GB_SEC_PRICE_USD = 0.0000133334
REQUEST_PRICE_USD = 0.20 / 1_000_000


def wait_for_update(lam, fn_name):
    while True:
        cfg = lam.get_function_configuration(FunctionName=fn_name)
        status = cfg.get("LastUpdateStatus", "Successful")
        if status == "Successful":
            return cfg
        if status == "Failed":
            raise RuntimeError(f"Lambda update failed: {cfg.get('LastUpdateStatusReason')}")
        time.sleep(1.0)


def invoke_timed(lam, fn_name, payload_bytes):
    t0 = time.perf_counter()
    resp = lam.invoke(FunctionName=fn_name, InvocationType="RequestResponse", Payload=payload_bytes)
    wall_ms = (time.perf_counter() - t0) * 1000.0
    if resp.get("FunctionError"):
        raise RuntimeError(f"Lambda invocation error: {resp['FunctionError']}")
    return wall_ms


def main():
    parser = argparse.ArgumentParser(description="Empirical AWS Graviton ARM64 Lambda power-tuning")
    parser.add_argument("--function-name", default="gridwatch-api-handler")
    parser.add_argument("--template", default="infra/template.yaml")
    parser.add_argument("--output", default="benchmarks/power_tuning.json")
    parser.add_argument("--apply-winner", action="store_true", help="Update template.yaml and Lambda to winning memory")
    args = parser.parse_args()

    lam = boto3.client("lambda")
    memory_sizes = [256, 512, 1024, 1536, 1792]
    event_payload = json.dumps({
        "version": "2.0",
        "rawPath": "/api/buildings/BLDG-01/telemetry",
        "pathParameters": {"id": "BLDG-01"},
        "queryStringParameters": {},
        "requestContext": {"http": {"method": "GET"}},
    }).encode("utf-8")

    results = []
    for mem in memory_sizes:
        print(f"Tuning {args.function_name} at MemorySize={mem} MB...")
        lam.update_function_configuration(FunctionName=args.function_name, MemorySize=mem)
        wait_for_update(lam, args.function_name)

        # 1 cold invocation + 2 warm invocations
        durations = []
        for i in range(3):
            ms = invoke_timed(lam, args.function_name, event_payload)
            durations.append(round(ms, 2))
            print(f"  Invocation {i + 1}/3: {ms:.2f} ms")

        avg_ms = round(statistics.mean(durations), 2)
        billed_ms = max(1.0, avg_ms)
        mem_gb = mem / 1024.0
        gb_seconds_per_req = mem_gb * (billed_ms / 1000.0)
        cost_per_1m = round((gb_seconds_per_req * ARM64_GB_SEC_PRICE_USD + REQUEST_PRICE_USD) * 1_000_000, 4)

        results.append({
            "memory_mb": mem,
            "durations_ms": durations,
            "avg_duration_ms": avg_ms,
            "billed_gb_seconds_per_req": round(gb_seconds_per_req, 6),
            "estimated_cost_per_1m_usd": cost_per_1m,
        })

    # Score balances cost and latency equally (normalized cost + normalized duration)
    min_cost = min(r["estimated_cost_per_1m_usd"] for r in results)
    min_dur = min(r["avg_duration_ms"] for r in results)
    for r in results:
        r["efficiency_score"] = round(
            0.5 * (r["estimated_cost_per_1m_usd"] / min_cost) + 0.5 * (r["avg_duration_ms"] / min_dur),
            4,
        )

    winner = min(results, key=lambda r: r["efficiency_score"])
    report = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "function_name": args.function_name,
        "architecture": "arm64",
        "winner": winner,
        "measurements": results,
    }

    os.makedirs(os.path.dirname(args.output), exist_ok=True)
    with open(args.output, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    print(f"Saved power tuning report to {args.output}. Winner: {winner['memory_mb']} MB")

    if args.apply_winner:
        lam.update_function_configuration(FunctionName=args.function_name, MemorySize=winner["memory_mb"])
        wait_for_update(lam, args.function_name)
        if os.path.exists(args.template):
            with open(args.template, "r", encoding="utf-8") as tf:
                content = tf.read()
            updated = re.sub(
                r"(Globals:\s*\n\s*Function:\s*\n(?:\s+.*\n)*?\s*MemorySize:\s*)\d+",
                rf"\g<1>{winner['memory_mb']}",
                content,
                count=1,
            )
            with open(args.template, "w", encoding="utf-8") as tf:
                tf.write(updated)
            print(f"Updated {args.template} Globals.Function.MemorySize to {winner['memory_mb']} MB")


if __name__ == "__main__":
    main()
