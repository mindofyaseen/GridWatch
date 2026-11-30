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
    assert len(body["fitnessChecks"]) == 7
