import json
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.join(ROOT, "backend"))

import app


def test_eval_rule_condition_operators():
    assert app._eval_rule_condition(90, "gt", 85) is True
    assert app._eval_rule_condition(85, "gte", 85) is True
    assert app._eval_rule_condition(10, "lt", 15) is True
    assert app._eval_rule_condition(15, "lte", 15) is True
    assert app._eval_rule_condition(10, "unknown", 15) is False


def test_ingest_rejects_invalid_building():
    resp = app.handle_ingest({"building_id": "BLDG;BAD", "grid_kw": 100})
    assert resp["statusCode"] == 400


def test_ingest_rejects_negative_values():
    resp = app.handle_ingest({"building_id": "BLDG-01", "grid_kw": -5, "solar_kw": 10})
    assert resp["statusCode"] == 400


def test_ingest_triggers_rules_and_writes_s3(monkeypatch):
    puts = []

    class FakeS3:
        def put_object(self, Bucket, Key, Body, ContentType):
            puts.append((Bucket, Key, json.loads(Body.decode("utf-8"))))

    monkeypatch.setattr(app, "s3", FakeS3())
    monkeypatch.setattr(app, "TELEMETRY_BUCKET", "telemetry-bkt")
    monkeypatch.setattr(app, "RULES_TABLE_NAME", "")

    resp = app.handle_ingest({
        "building_id": "BLDG-01",
        "timestamp": "2026-11-30T21:00:00Z",
        "grid_kw": 260,
        "solar_kw": 10,
        "hvac_kw": 120,
        "lighting_kw": 50,
        "tariff_usd_per_kwh": 0.30,
    })
    assert resp["statusCode"] == 201
    body = json.loads(resp["body"])
    assert body["waste_classification"] == "critical_waste"
    assert len(body["triggered_alerts"]) >= 3
    assert len(puts) == 1
    assert puts[0][0] == "telemetry-bkt"
    assert puts[0][1].startswith("landing/date_str=2026-11-30/BLDG-01_ing-")


def test_forecast_rejects_invalid_building():
    resp = app.handle_forecast("INVALID;123")
    assert resp["statusCode"] == 400


def test_forecast_computes_7day_bess_dispatch(monkeypatch):
    monkeypatch.setattr(app, "_get_cached_payload", lambda key: None)
    monkeypatch.setattr(app, "_put_cached_payload", lambda key, data, ttl_seconds=300: None)
    mock_rows = [
        {
            "building_name": "North Science Lab",
            "hour_of_day": str(h),
            "avg_kw": "210.0",
            "solar_kw": "80.0" if 8 <= h <= 16 else "0.0",
            "waste_kw": "18.0",
            "avg_tariff": "0.31" if 17 <= h <= 20 else "0.15",
        }
        for h in range(24)
    ]
    monkeypatch.setattr(app, "_run_athena_query", lambda sql: (mock_rows, 1100000, 540, "qid-fc-1"))

    resp = app.handle_forecast("BLDG-01", nocache=True)
    assert resp["statusCode"] == 200
    body = json.loads(resp["body"])
    assert body["building_id"] == "BLDG-01"
    assert len(body["daily"]) == 7
    assert len(body["hourly_sample"]) == 24
    assert body["summary"]["projected_7day_savings_usd"] > 0
    assert body["summary"]["peak_kw_shaved"] > 0
    assert body["summary"]["recommended_bess_window"] == "17:00 to 20:00"


def test_forecast_returns_warm_cache_when_present(monkeypatch):
    monkeypatch.setattr(
        app,
        "_get_cached_payload",
        lambda key: {"building_id": "BLDG-01", "daily": [], "summary": {}},
    )
    resp = app.handle_forecast("BLDG-01", nocache=False)
    assert resp["statusCode"] == 200
    body = json.loads(resp["body"])
    assert body["query_metrics"]["CacheStatus"] == "WARM CACHE"
    assert body["query_metrics"]["DataScannedMB"] == 0.0


def test_lambda_handler_routes_forecast_and_ingest(monkeypatch):
    monkeypatch.setattr(app, "handle_forecast", lambda bid, nocache=False: app._response(200, {"building_id": bid}))
    monkeypatch.setattr(app, "handle_ingest", lambda body: app._response(201, {"ok": True}))

    r1 = app.lambda_handler({"rawPath": "/api/forecast/BLDG-03", "requestContext": {"http": {"method": "GET"}}}, None)
    assert r1["statusCode"] == 200
    assert json.loads(r1["body"])["building_id"] == "BLDG-03"

    r2 = app.lambda_handler(
        {"rawPath": "/api/ingest", "requestContext": {"http": {"method": "POST"}}, "body": json.dumps({"building_id": "BLDG-01"})},
        None,
    )
    assert r2["statusCode"] == 201
