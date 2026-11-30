import argparse
import json
import sys
import time
import urllib.error
import urllib.request

DEFAULT_CLOUDFRONT = "https://d1669xqhgwkqrb.cloudfront.net"
DEFAULT_API = "https://bfg22w2rq1.execute-api.us-east-1.amazonaws.com"


def request_json(url, method="GET", payload=None, retries=3):
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"Content-Type": "application/json"} if payload is not None else {}
    last_err = None
    for _ in range(retries):
        try:
            req = urllib.request.Request(url, data=data, headers=headers, method=method)
            t0 = time.perf_counter()
            with urllib.request.urlopen(req, timeout=45) as resp:
                ms = int((time.perf_counter() - t0) * 1000)
                body = json.loads(resp.read().decode("utf-8"))
                return resp.status, ms, body
        except Exception as exc:
            last_err = exc
            time.sleep(1)
    raise last_err


def check_cloudfront_headers(cf_url):
    req = urllib.request.Request(cf_url, method="HEAD")
    with urllib.request.urlopen(req, timeout=20) as resp:
        assert resp.status == 200, f"Expected 200, got {resp.status}"
        hdrs = {k.lower(): v for k, v in resp.headers.items()}
        for required in (
            "strict-transport-security",
            "x-content-type-options",
            "x-frame-options",
            "referrer-policy",
        ):
            assert required in hdrs, f"Missing security header: {required}"
        print(f"[PASS] CloudFront HEAD {cf_url} -> 200 OK with 4 security headers")


def main():
    parser = argparse.ArgumentParser(description="GridWatch v5 Live AWS E2E Integration Suite")
    parser.add_argument("--cloudfront", default=DEFAULT_CLOUDFRONT)
    parser.add_argument("--api", default=DEFAULT_API)
    args = parser.parse_args()

    api = args.api.rstrip("/")
    check_cloudfront_headers(args.cloudfront)

    # 1. Read endpoints
    read_paths = [
        "/api/overview",
        "/api/buildings/BLDG-01/telemetry?nocache=true",
        "/api/buildings/BLDG-01/telemetry",
        "/api/duel/BLDG-01",
        "/api/guardrails/status",
        "/api/heatmap",
        "/api/esg-brief",
        "/api/forecast/BLDG-01",
    ]
    for path in read_paths:
        status, ms, body = request_json(api + path)
        assert status in (200, 201), f"{path} returned {status}"
        if path == "/api/guardrails/status":
            assert len(body.get("fitnessChecks", [])) == 12, "Expected 12 fitnessChecks"
            assert body.get("xrayTracing") is True, "Expected xrayTracing=True"
        if path == "/api/forecast/BLDG-01":
            assert len(body.get("daily", [])) == 7, "Expected 7 daily forecast points"
        print(f"[PASS] GET {path} -> {status} ({ms} ms)")

    # 2. Rules CRUD lifecycle
    st, _, created_rule = request_json(
        api + "/api/rules",
        method="POST",
        payload={
            "building_id": "BLDG-01",
            "metric": "hvac_kw",
            "operator": "gt",
            "threshold": 92.5,
            "severity": "warning",
            "enabled": True,
            "description": "E2E automated test rule",
        },
    )
    assert st == 201
    rule_id = created_rule["rule"]["rule_id"]
    st, _, rules_list = request_json(api + "/api/rules")
    assert st == 200 and any(r["rule_id"] == rule_id for r in rules_list["rules"])
    st, _, upd_rule = request_json(api + f"/api/rules/{rule_id}", method="PUT", payload={"enabled": False})
    assert st == 200 and upd_rule["rule"]["enabled"] is False
    st, _, del_rule = request_json(api + f"/api/rules/{rule_id}", method="DELETE")
    assert st == 200 and del_rule["deleted"] is True
    print(f"[PASS] /api/rules CRUD lifecycle ({rule_id})")

    # 3. WorkOrders CRUD lifecycle
    st, _, created_wo = request_json(
        api + "/api/workorders",
        method="POST",
        payload={
            "building_id": "BLDG-01",
            "title": "E2E Test Work Order",
            "category": "HVAC",
            "severity": "warning",
            "assignee": "E2E Runner",
            "estimated_monthly_savings_usd": 500,
            "notes": "Automated integration test",
        },
    )
    assert st == 201
    order_id = created_wo["workorder"]["order_id"]
    st, _, wo_list = request_json(api + "/api/workorders")
    assert st == 200 and any(w["order_id"] == order_id for w in wo_list["workorders"])
    st, _, patch_wo = request_json(
        api + f"/api/workorders/{order_id}",
        method="PATCH",
        payload={"status": "Verified Closed", "notes": "Verified by E2E"},
    )
    assert st == 200 and patch_wo["workorder"]["status"] == "Verified Closed"
    st, _, del_wo = request_json(api + f"/api/workorders/{order_id}", method="DELETE")
    assert st == 200 and del_wo["deleted"] is True
    print(f"[PASS] /api/workorders CRUD lifecycle ({order_id})")

    # 4. Live Ingest
    st, ms, ing = request_json(
        api + "/api/ingest",
        method="POST",
        payload={
            "building_id": "BLDG-01",
            "grid_kw": 265,
            "solar_kw": 12,
            "hvac_kw": 115,
            "lighting_kw": 40,
            "tariff_usd_per_kwh": 0.30,
        },
    )
    assert st == 201 and ing.get("ingestion_id") and len(ing.get("triggered_alerts", [])) >= 1
    print(f"[PASS] POST /api/ingest -> {ing['ingestion_id']} ({len(ing['triggered_alerts'])} rules fired, {ms} ms)")

    print("\nALL LIVE AWS E2E CHECKS PASSED 100%.")


if __name__ == "__main__":
    try:
        main()
    except Exception as err:
        print(f"[FAIL] E2E suite failed: {err}")
        sys.exit(1)
