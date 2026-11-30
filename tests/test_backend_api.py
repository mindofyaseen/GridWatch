import json
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.join(ROOT, "backend"))

import app


def test_validate_building_id():
    assert app._validate_building_id("BLDG-01") is True
    assert app._validate_building_id("BLDG_12") is True
    assert app._validate_building_id("BLDG-01; DROP TABLE") is False
    assert app._validate_building_id("") is False


def test_cost_and_co2_formula():
    one_tb = 1024 ** 4
    res = app._calculate_query_cost_and_co2(one_tb, 1000, cache_status="COLD PARQUET")
    assert res["EstimatedQueryCostUSD"] == 5.0
    assert res["DataScannedInBytes"] == one_tb
    assert res["CacheStatus"] == "COLD PARQUET"
    assert res["EstimatedCO2Grams"] > 0


def test_cors_headers_on_response():
    resp = app._response(200, {"ok": True})
    assert resp["statusCode"] == 200
    assert resp["headers"]["Access-Control-Allow-Origin"] == "*"
    assert json.loads(resp["body"]) == {"ok": True}


def test_consolidated_sql_uses_partition_pruning():
    sql = app._build_building_sql("smart_meter_telemetry_parquet", "BLDG-01", "2026-09-01", "2026-11-30")
    assert "WHERE building_id = 'BLDG-01'" in sql
    assert "date_str BETWEEN '2026-09-01' AND '2026-11-30'" in sql
    assert "GROUP BY GROUPING SETS" in sql


def test_guardrails_status_endpoint():
    resp = app.lambda_handler({"rawPath": "/api/guardrails/status", "requestContext": {"http": {"method": "GET"}}}, None)
    assert resp["statusCode"] == 200
    body = json.loads(resp["body"])
    assert body["architecture"] == "arm64"
    assert body["partitionProjection"] is True
    assert len(body["fitnessChecks"]) == 12
    assert body["xrayTracing"] is True
    assert body["opsDashboard"] == "gridwatch-ops-dashboard"
    assert body["preWarmerSchedule"] == "rate(5 minutes)"
    assert "HSTS" in body["securityHeaders"]


def test_options_preflight_returns_200():
    resp = app.lambda_handler({"rawPath": "/api/overview", "requestContext": {"http": {"method": "OPTIONS"}}}, None)
    assert resp["statusCode"] == 200
    assert resp["headers"]["Access-Control-Allow-Methods"] == "GET,POST,PUT,PATCH,DELETE,OPTIONS"


def test_invalid_building_id_returns_400():
    resp = app.lambda_handler(
        {"rawPath": "/api/buildings/BLDG-01;DROP/telemetry", "requestContext": {"http": {"method": "GET"}}},
        None,
    )
    assert resp["statusCode"] == 400


def test_prewarm_event_calls_handle_overview(monkeypatch):
    called = {"count": 0}

    def fake_overview(nocache=False):
        called["count"] += 1
        assert nocache is True
        return app._response(200, {"ok": True})

    monkeypatch.setattr(app, "handle_overview", fake_overview)
    res = app.lambda_handler({"action": "prewarm_overview", "source": "aws.events"}, None)
    assert res["status"] == "prewarmed"
    assert res["cache_key"] == "overview_v2"
    assert called["count"] == 1


def test_compute_esg_scales():
    scales = app._compute_esg_scales(10000.0)
    assert len(scales) == 3
    assert [s["monthlyQueries"] for s in scales] == [10000, 100000, 1000000]
    for s in scales:
        assert s["v1ScannedGB"] > s["v4ScannedGB"]
        assert s["dataAvoidedGB"] > 0
        assert s["awsCostSavedUsd"] > 0
        assert s["cloudCo2AvoidedKg"] > 0


def test_handle_heatmap_with_mocked_athena(monkeypatch):
    monkeypatch.setattr(app, "_get_cached_payload", lambda key: None)
    monkeypatch.setattr(app, "_put_cached_payload", lambda key, data, ttl_seconds=300: None)
    mock_rows = [
        {
            "building_id": "BLDG-01",
            "building_name": "North Science Lab",
            "hour_of_day": "14",
            "avg_kw": "420.5",
            "waste_kw": "55.2",
            "solar_kw": "120.0",
            "waste_usd_hr": "8.28",
        }
    ]
    monkeypatch.setattr(
        app,
        "_run_athena_query",
        lambda sql: (mock_rows, 1250000, 650, "qid-hm-1"),
    )
    resp = app.handle_heatmap(nocache=True)
    assert resp["statusCode"] == 200
    body = json.loads(resp["body"])
    assert len(body["buildings"]) == 1
    assert body["buildings"][0]["building_id"] == "BLDG-01"
    assert len(body["buildings"][0]["hours"]) == 1
    assert body["buildings"][0]["hours"][0]["hour"] == 14
    assert body["buildings"][0]["hours"][0]["waste_kw"] == 55.2


def test_handle_esg_brief_with_mocked_athena(monkeypatch):
    monkeypatch.setattr(app, "_get_cached_payload", lambda key: None)
    monkeypatch.setattr(app, "_put_cached_payload", lambda key, data, ttl_seconds=300: None)
    mock_overview = {
        "summary": {
            "total_consumed_kwh": 1000000.0,
            "total_solar_kwh": 280000.0,
            "total_waste_kwh": 120000.0,
            "total_waste_cost_usd": 18000.0,
            "solar_offset_pct": 28.0,
        },
        "query_metrics": {"DataScannedInBytes": 950000, "EngineExecutionTimeInMillis": 510},
    }
    monkeypatch.setattr(app, "handle_overview", lambda nocache=False: app._response(200, mock_overview))
    resp = app.handle_esg_brief(nocache=True)
    assert resp["statusCode"] == 200
    body = json.loads(resp["body"])
    assert body["campusImpact"]["solarOffsetPct"] == 28.0
    assert body["campusImpact"]["avoidableCo2Tons"] > 0
    assert len(body["cloudImpactScales"]) == 3
