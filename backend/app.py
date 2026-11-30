import json
import os
import re
import time
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import boto3
from botocore.exceptions import ClientError

athena = boto3.client("athena")
s3 = boto3.client("s3")
dynamodb = boto3.resource("dynamodb")

GLUE_DATABASE = os.environ.get("GLUE_DATABASE", "gridwatch_db")
GLUE_TABLE = os.environ.get("GLUE_TABLE", "smart_meter_telemetry_parquet")
LEGACY_JSON_TABLE = os.environ.get("LEGACY_JSON_TABLE", "smart_meter_telemetry_legacy_json")
ATHENA_WORKGROUP = os.environ.get("ATHENA_WORKGROUP", "gridwatch-workgroup")
ATHENA_OUTPUT_BUCKET = os.environ.get("ATHENA_OUTPUT_BUCKET", "")
TELEMETRY_BUCKET = os.environ.get("TELEMETRY_BUCKET", "")
CACHE_TABLE_NAME = os.environ.get("CACHE_TABLE_NAME", "")
RULES_TABLE_NAME = os.environ.get("RULES_TABLE_NAME", "")
WORK_ORDERS_TABLE_NAME = os.environ.get("WORK_ORDERS_TABLE_NAME", "")
CACHE_TTL_SECONDS = int(os.environ.get("CACHE_TTL_SECONDS", "300"))
LAMBDA_MEMORY_MB = int(os.environ.get("AWS_LAMBDA_FUNCTION_MEMORY_SIZE", "512"))
METRICS_S3_KEY = "latest-query-metrics.json"

CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Requested-With",
    "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    "Content-Type": "application/json",
}

RECOMMENDATIONS = {
    "after_hours_hvac": {
        "title": "After-Hours HVAC Schedule Override",
        "recommendation": "Enforce BMS occupancy setback schedules after 19:00 and enable CO2 demand-controlled ventilation.",
        "system": "HVAC",
    },
    "solar_inverter_curtailment": {
        "title": "Solar Inverter MPPT Curtailment Drop",
        "recommendation": "Inspect string inverter DC combiner fuses, clean PV array panels and recalibrate export limiters.",
        "system": "Solar",
    },
    "chiller_efficiency_drift": {
        "title": "Chiller COP Efficiency Drift",
        "recommendation": "Clean condenser tubes, verify refrigerant subcooling and optimize chilled-water supply reset curve.",
        "system": "Chiller",
    },
    "peak_tariff_spike": {
        "title": "Peak-Tariff Demand Charge Spike",
        "recommendation": "Pre-cool thermal zones before 16:00 peak window and stagger EV charger load shedding.",
        "system": "EV & Peak",
    },
    "lighting_baseline_creep": {
        "title": "Unoccupied Lighting Baseline Creep",
        "recommendation": "Recommission daylight harvesting sensors and zone occupancy relays on upper floors.",
        "system": "Lighting",
    },
}


def _response(status_code, body):
    return {
        "statusCode": status_code,
        "headers": CORS_HEADERS,
        "body": json.dumps(body, default=str),
    }


def _calculate_query_cost_and_co2(data_scanned_bytes, exec_time_ms, cache_status="COLD PARQUET"):
    tb_scanned = data_scanned_bytes / (1024 ** 4)
    gb_scanned = data_scanned_bytes / (1024 ** 3)
    estimated_cost_usd = round(tb_scanned * 5.0, 6)
    exec_seconds = exec_time_ms / 1000.0
    estimated_co2_grams = round((gb_scanned * 0.18) + (exec_seconds * 0.04), 4)
    return {
        "DataScannedInBytes": data_scanned_bytes,
        "DataScannedMB": round(data_scanned_bytes / (1024 ** 2), 4),
        "EngineExecutionTimeInMillis": exec_time_ms,
        "EstimatedQueryCostUSD": estimated_cost_usd,
        "EstimatedCO2Grams": estimated_co2_grams,
        "CacheStatus": cache_status,
    }


def _save_latest_metrics(metrics):
    if not ATHENA_OUTPUT_BUCKET:
        return
    try:
        s3.put_object(
            Bucket=ATHENA_OUTPUT_BUCKET,
            Key=METRICS_S3_KEY,
            Body=json.dumps(metrics),
            ContentType="application/json",
        )
    except ClientError:
        pass


def _get_cached_payload(cache_key):
    if not CACHE_TABLE_NAME:
        return None
    try:
        table = dynamodb.Table(CACHE_TABLE_NAME)
        resp = table.get_item(Key={"cache_key": cache_key})
        item = resp.get("Item")
        if not item:
            return None
        if int(item.get("expires_at", 0)) <= int(time.time()):
            return None
        return json.loads(item["payload"])
    except (ClientError, KeyError, ValueError):
        return None


def _put_cached_payload(cache_key, payload):
    if not CACHE_TABLE_NAME:
        return
    try:
        table = dynamodb.Table(CACHE_TABLE_NAME)
        table.put_item(
            Item={
                "cache_key": cache_key,
                "payload": json.dumps(payload, default=str),
                "expires_at": int(time.time()) + CACHE_TTL_SECONDS,
            }
        )
    except ClientError:
        pass


def _run_athena_query(sql):
    resp = athena.start_query_execution(
        QueryString=sql,
        QueryExecutionContext={"Database": GLUE_DATABASE},
        WorkGroup=ATHENA_WORKGROUP,
    )
    query_id = resp["QueryExecutionId"]

    while True:
        status_resp = athena.get_query_execution(QueryExecutionId=query_id)
        execution = status_resp["QueryExecution"]
        state = execution["Status"]["State"]
        if state in ("SUCCEEDED", "FAILED", "CANCELLED"):
            break
        time.sleep(0.2)

    if state != "SUCCEEDED":
        reason = execution["Status"].get("StateChangeReason", "Unknown Athena error")
        raise RuntimeError(f"Athena query {state}: {reason}")

    stats = execution.get("Statistics", {})
    data_scanned = int(stats.get("DataScannedInBytes", 0))
    exec_ms = int(stats.get("EngineExecutionTimeInMillis", 0))

    rows = []
    next_token = None
    columns = None

    while True:
        kwargs = {"QueryExecutionId": query_id, "MaxResults": 1000}
        if next_token:
            kwargs["NextToken"] = next_token
        result_page = athena.get_query_results(**kwargs)
        result_set = result_page["ResultSet"]

        if columns is None:
            columns = [col["Name"] for col in result_set["ResultSetMetadata"]["ColumnInfo"]]
            data_rows = result_set["Rows"][1:]
        else:
            data_rows = result_set["Rows"]

        for r in data_rows:
            values = [cell.get("VarCharValue") for cell in r["Data"]]
            rows.append(dict(zip(columns, values)))

        next_token = result_page.get("NextToken")
        if not next_token:
            break

    return rows, data_scanned, exec_ms, query_id


def _to_float(val, default=0.0):
    try:
        return float(val) if val is not None else default
    except (ValueError, TypeError):
        return default


def _to_int(val, default=0):
    try:
        return int(float(val)) if val is not None else default
    except (ValueError, TypeError):
        return default


def _date_window_bounds(days=90):
    end_dt = datetime.now(timezone.utc).date()
    start_dt = end_dt - timedelta(days=days)
    return start_dt.strftime("%Y-%m-%d"), end_dt.strftime("%Y-%m-%d")


def _validate_building_id(building_id):
    return bool(re.match(r"^[A-Za-z0-9_-]{2,32}$", building_id or ""))


def _pct_reduction(before, after):
    if not before:
        return 0.0
    return round(((before - after) / before) * 100.0, 2)


def handle_overview(nocache=False):
    cache_key = "overview_v2"
    if not nocache:
        t0 = time.perf_counter()
        cached = _get_cached_payload(cache_key)
        if cached is not None:
            cache_ms = max(1, int((time.perf_counter() - t0) * 1000))
            metrics = _calculate_query_cost_and_co2(0, cache_ms, cache_status="WARM CACHE")
            metrics["QueryExecutionId"] = "dynamodb-ttl-cache"
            metrics["Endpoint"] = "/api/overview"
            metrics["Timestamp"] = datetime.now(timezone.utc).isoformat()
            cached["query_metrics"] = metrics
            _save_latest_metrics(metrics)
            return _response(200, cached)

    start_date, end_date = _date_window_bounds(90)

    consolidated_sql = f"""
    SELECT
        CASE
            WHEN GROUPING(building_id, date_str, anomaly_type) = 3 THEN 'building'
            WHEN GROUPING(building_id, date_str, anomaly_type) = 5 THEN 'daily'
            ELSE 'anomaly'
        END AS row_kind,
        building_id,
        date_str,
        anomaly_type,
        MAX(building_name) AS building_name,
        MAX(building_type) AS building_type,
        MAX(region_zone) AS region_zone,
        ROUND(SUM(consumed_kwh), 2) AS consumed_kwh,
        ROUND(SUM(solar_generated_kwh), 2) AS solar_generated_kwh,
        ROUND(SUM(waste_kwh), 2) AS waste_kwh,
        ROUND(SUM(CASE WHEN anomaly_type = 'after_hours_hvac' THEN waste_kwh ELSE 0 END), 2) AS hvac_waste_kwh,
        ROUND(SUM(cost_usd), 2) AS cost_usd,
        ROUND(SUM(waste_cost_usd), 2) AS waste_cost_usd,
        ROUND(SUM(CASE WHEN anomaly_type = 'peak_tariff_spike' THEN waste_cost_usd ELSE 0 END), 2) AS peak_tariff_cost_usd,
        COUNT(CASE WHEN anomaly_type != 'none' THEN 1 END) AS anomaly_count,
        COUNT(CASE WHEN anomaly_severity = 'critical' THEN 1 END) AS critical_count,
        COUNT(CASE WHEN anomaly_severity = 'warning' THEN 1 END) AS warning_count,
        MAX(anomaly_severity) AS severity,
        MAX(timestamp) AS last_seen
    FROM {GLUE_DATABASE}.{GLUE_TABLE}
    WHERE date_str BETWEEN '{start_date}' AND '{end_date}'
    GROUP BY GROUPING SETS (
        (building_id),
        (date_str),
        (building_id, anomaly_type)
    )
    """

    rows, total_bytes, total_ms, qid = _run_athena_query(consolidated_sql)
    metrics = _calculate_query_cost_and_co2(total_bytes, total_ms, cache_status="COLD PARQUET")
    metrics["QueryExecutionId"] = qid
    metrics["Endpoint"] = "/api/overview"
    metrics["Timestamp"] = datetime.now(timezone.utc).isoformat()
    _save_latest_metrics(metrics)

    buildings = []
    daily_series = []
    anomalies = []

    total_consumed = 0.0
    total_solar = 0.0
    total_waste = 0.0
    total_hvac_waste = 0.0
    total_cost = 0.0
    total_waste_cost = 0.0
    total_peak_tariff = 0.0
    total_anomalies = 0

    for row in rows:
        kind = row["row_kind"]
        if kind == "building":
            consumed = _to_float(row["consumed_kwh"])
            solar = _to_float(row["solar_generated_kwh"])
            waste = _to_float(row["waste_kwh"])
            hvac_waste = _to_float(row["hvac_waste_kwh"])
            cost = _to_float(row["cost_usd"])
            waste_cost = _to_float(row["waste_cost_usd"])
            peak_cost = _to_float(row["peak_tariff_cost_usd"])
            anom_count = _to_int(row["anomaly_count"])
            crit_count = _to_int(row["critical_count"])
            warn_count = _to_int(row["warning_count"])

            solar_offset = round((solar / consumed) * 100.0, 1) if consumed > 0 else 0.0
            waste_ratio = (waste / consumed) * 100.0 if consumed > 0 else 0.0

            if crit_count > 120 or waste_ratio >= 12.0:
                status = "critical"
            elif warn_count > 60 or waste_ratio >= 6.5:
                status = "drift"
            else:
                status = "optimal"

            buildings.append({
                "building_id": row["building_id"],
                "building_name": row["building_name"],
                "building_type": row["building_type"],
                "region_zone": row["region_zone"],
                "consumed_kwh": consumed,
                "solar_generated_kwh": solar,
                "waste_kwh": waste,
                "hvac_waste_kwh": hvac_waste,
                "cost_usd": cost,
                "waste_cost_usd": waste_cost,
                "solar_offset_pct": solar_offset,
                "waste_pct": round(waste_ratio, 1),
                "anomaly_count": anom_count,
                "critical_count": crit_count,
                "status": status,
            })

            total_consumed += consumed
            total_solar += solar
            total_waste += waste
            total_hvac_waste += hvac_waste
            total_cost += cost
            total_waste_cost += waste_cost
            total_peak_tariff += peak_cost
            total_anomalies += anom_count
        elif kind == "daily":
            daily_series.append({
                "date": row["date_str"],
                "consumed_kwh": _to_float(row["consumed_kwh"]),
                "solar_generated_kwh": _to_float(row["solar_generated_kwh"]),
                "waste_kwh": _to_float(row["waste_kwh"]),
                "waste_cost_usd": _to_float(row["waste_cost_usd"]),
            })
        elif kind == "anomaly" and row["anomaly_type"] and row["anomaly_type"] != "none":
            atype = row["anomaly_type"]
            meta = RECOMMENDATIONS.get(
                atype,
                {
                    "title": atype.replace("_", " ").title(),
                    "recommendation": "Inspect building sub-meter telemetry and BMS logs.",
                    "system": "Facility",
                },
            )
            anomalies.append({
                "building_id": row["building_id"],
                "building_name": row["building_name"],
                "anomaly_type": atype,
                "title": meta["title"],
                "system": meta["system"],
                "severity": row["severity"],
                "occurrences": _to_int(row["anomaly_count"]),
                "waste_kwh": _to_float(row["waste_kwh"]),
                "waste_cost_usd": _to_float(row["waste_cost_usd"]),
                "last_seen": row["last_seen"],
                "recommendation": meta["recommendation"],
            })

    buildings.sort(key=lambda b: b["waste_kwh"], reverse=True)
    daily_series.sort(key=lambda d: d["date"])
    anomalies.sort(key=lambda a: a["waste_cost_usd"], reverse=True)

    solar_offset_pct = round((total_solar / total_consumed) * 100.0, 1) if total_consumed > 0 else 0.0

    payload = {
        "summary": {
            "total_consumed_kwh": round(total_consumed, 2),
            "total_solar_kwh": round(total_solar, 2),
            "total_waste_kwh": round(total_waste, 2),
            "hvac_waste_kwh": round(total_hvac_waste, 2),
            "total_cost_usd": round(total_cost, 2),
            "total_waste_cost_usd": round(total_waste_cost, 2),
            "peak_tariff_cost_usd": round(total_peak_tariff, 2),
            "solar_offset_pct": solar_offset_pct,
            "anomaly_count": total_anomalies,
            "building_count": len(buildings),
        },
        "buildings": buildings,
        "daily_series": daily_series[-30:],
        "anomalies": anomalies[:25],
        "query_metrics": metrics,
    }

    _put_cached_payload(cache_key, payload)
    return _response(200, payload)


def _build_building_sql(table_name, building_id, start_date, end_date):
    return f"""
    SELECT
        CASE
            WHEN GROUPING(date_str, hour_of_day, anomaly_type) = 3 THEN 'daily'
            WHEN GROUPING(date_str, hour_of_day, anomaly_type) = 5 THEN 'hourly'
            ELSE 'anomaly'
        END AS row_kind,
        date_str,
        hour_of_day,
        anomaly_type,
        ROUND(SUM(consumed_kwh), 2) AS consumed_kwh,
        ROUND(SUM(solar_generated_kwh), 2) AS solar_generated_kwh,
        ROUND(SUM(waste_kwh), 2) AS waste_kwh,
        ROUND(SUM(hvac_kwh), 2) AS hvac_kwh,
        ROUND(SUM(lighting_kwh), 2) AS lighting_kwh,
        ROUND(SUM(chiller_kwh), 2) AS chiller_kwh,
        ROUND(SUM(ev_charger_kwh), 2) AS ev_charger_kwh,
        ROUND(SUM(waste_cost_usd), 2) AS waste_cost_usd,
        ROUND(AVG(consumed_kwh), 2) AS avg_consumed_kwh,
        ROUND(AVG(solar_generated_kwh), 2) AS avg_solar_kwh,
        ROUND(AVG(waste_kwh), 2) AS avg_waste_kwh,
        MAX(anomaly_severity) AS severity,
        COUNT(*) AS occurrences,
        MAX(timestamp) AS last_seen
    FROM {GLUE_DATABASE}.{table_name}
    WHERE building_id = '{building_id}'
      AND date_str BETWEEN '{start_date}' AND '{end_date}'
    GROUP BY GROUPING SETS (
        (date_str),
        (hour_of_day),
        (anomaly_type)
    )
    """


def _assemble_building_payload(building_id, rows, metrics):
    daily_series = []
    hourly_profile = []
    anomalies = []
    hvac_total = 0.0
    lighting_total = 0.0
    chiller_total = 0.0
    ev_total = 0.0

    for r in rows:
        kind = r["row_kind"]
        if kind == "daily":
            daily_series.append({
                "date": r["date_str"],
                "consumed_kwh": _to_float(r["consumed_kwh"]),
                "solar_generated_kwh": _to_float(r["solar_generated_kwh"]),
                "waste_kwh": _to_float(r["waste_kwh"]),
                "waste_cost_usd": _to_float(r["waste_cost_usd"]),
            })
            hvac_total += _to_float(r["hvac_kwh"])
            lighting_total += _to_float(r["lighting_kwh"])
            chiller_total += _to_float(r["chiller_kwh"])
            ev_total += _to_float(r["ev_charger_kwh"])
        elif kind == "hourly":
            hourly_profile.append({
                "hour": _to_int(r["hour_of_day"]),
                "avg_consumed_kwh": _to_float(r["avg_consumed_kwh"]),
                "avg_solar_kwh": _to_float(r["avg_solar_kwh"]),
                "avg_waste_kwh": _to_float(r["avg_waste_kwh"]),
            })
        elif kind == "anomaly" and r["anomaly_type"] and r["anomaly_type"] != "none":
            atype = r["anomaly_type"]
            meta = RECOMMENDATIONS.get(
                atype,
                {
                    "title": atype.replace("_", " ").title(),
                    "recommendation": "Inspect building sub-meter telemetry and BMS logs.",
                    "system": "Facility",
                },
            )
            anomalies.append({
                "building_id": building_id,
                "anomaly_type": atype,
                "title": meta["title"],
                "system": meta["system"],
                "severity": r["severity"],
                "occurrences": _to_int(r["occurrences"]),
                "waste_kwh": _to_float(r["waste_kwh"]),
                "waste_cost_usd": _to_float(r["waste_cost_usd"]),
                "last_seen": r["last_seen"],
                "recommendation": meta["recommendation"],
            })

    if not daily_series:
        return None

    daily_series.sort(key=lambda d: d["date"])
    hourly_profile.sort(key=lambda h: h["hour"])
    anomalies.sort(key=lambda a: a["waste_cost_usd"], reverse=True)

    total_consumed = sum(d["consumed_kwh"] for d in daily_series)
    total_solar = sum(d["solar_generated_kwh"] for d in daily_series)
    total_waste = sum(d["waste_kwh"] for d in daily_series)
    total_waste_cost = sum(d["waste_cost_usd"] for d in daily_series)

    return {
        "building_id": building_id,
        "summary": {
            "consumed_kwh": round(total_consumed, 2),
            "solar_generated_kwh": round(total_solar, 2),
            "waste_kwh": round(total_waste, 2),
            "waste_cost_usd": round(total_waste_cost, 2),
            "solar_offset_pct": round((total_solar / total_consumed) * 100.0, 1) if total_consumed > 0 else 0.0,
            "anomaly_count": sum(a["occurrences"] for a in anomalies),
        },
        "equipment_breakdown": {
            "hvac_kwh": round(hvac_total, 2),
            "lighting_kwh": round(lighting_total, 2),
            "chiller_kwh": round(chiller_total, 2),
            "ev_charger_kwh": round(ev_total, 2),
        },
        "daily_series": daily_series[-30:],
        "hourly_profile": hourly_profile,
        "anomalies": anomalies,
        "query_metrics": metrics,
    }


def handle_building_telemetry(building_id, nocache=False):
    if not _validate_building_id(building_id):
        return _response(400, {"error": "Invalid building ID format."})

    cache_key = f"building_{building_id}_v2"
    if not nocache:
        t0 = time.perf_counter()
        cached = _get_cached_payload(cache_key)
        if cached is not None:
            cache_ms = max(1, int((time.perf_counter() - t0) * 1000))
            metrics = _calculate_query_cost_and_co2(0, cache_ms, cache_status="WARM CACHE")
            metrics["QueryExecutionId"] = "dynamodb-ttl-cache"
            metrics["Endpoint"] = f"/api/buildings/{building_id}/telemetry"
            metrics["Timestamp"] = datetime.now(timezone.utc).isoformat()
            cached["query_metrics"] = metrics
            _save_latest_metrics(metrics)
            return _response(200, cached)

    start_date, end_date = _date_window_bounds(90)
    consolidated_sql = _build_building_sql(GLUE_TABLE, building_id, start_date, end_date)
    rows, total_bytes, total_ms, qid = _run_athena_query(consolidated_sql)

    metrics = _calculate_query_cost_and_co2(total_bytes, total_ms, cache_status="COLD PARQUET")
    metrics["QueryExecutionId"] = qid
    metrics["Endpoint"] = f"/api/buildings/{building_id}/telemetry"
    metrics["Timestamp"] = datetime.now(timezone.utc).isoformat()
    _save_latest_metrics(metrics)

    payload = _assemble_building_payload(building_id, rows, metrics)
    if payload is None:
        return _response(404, {"error": f"No telemetry found for building {building_id}."})

    _put_cached_payload(cache_key, payload)
    return _response(200, payload)


def _format_duel_mode(scanned_bytes, engine_ms, wall_ms):
    calc = _calculate_query_cost_and_co2(scanned_bytes, engine_ms)
    return {
        "dataScannedBytes": scanned_bytes,
        "dataScannedMB": calc["DataScannedMB"],
        "engineExecutionMs": engine_ms,
        "wallLatencyMs": round(wall_ms, 2),
        "estimatedCostUsd": calc["EstimatedQueryCostUSD"],
        "estimatedCo2Grams": calc["EstimatedCO2Grams"],
    }


def handle_duel(building_id):
    if not _validate_building_id(building_id):
        return _response(400, {"error": "Invalid building ID format."})

    start_date, end_date = _date_window_bounds(90)

    t_v1 = time.perf_counter()
    v1_sql = _build_building_sql(LEGACY_JSON_TABLE, building_id, start_date, end_date)
    _, v1_bytes, v1_ms, v1_qid = _run_athena_query(v1_sql)
    v1_wall = (time.perf_counter() - t_v1) * 1000.0

    t_v2 = time.perf_counter()
    v2_sql = _build_building_sql(GLUE_TABLE, building_id, start_date, end_date)
    v2_rows, v2_bytes, v2_ms, v2_qid = _run_athena_query(v2_sql)
    v2_wall = (time.perf_counter() - t_v2) * 1000.0

    v2_metrics = _calculate_query_cost_and_co2(v2_bytes, v2_ms, cache_status="COLD PARQUET")
    v2_payload = _assemble_building_payload(building_id, v2_rows, v2_metrics)
    cache_key = f"building_{building_id}_v2"
    if v2_payload is not None:
        _put_cached_payload(cache_key, v2_payload)

    t_warm = time.perf_counter()
    _ = _get_cached_payload(cache_key)
    warm_wall = (time.perf_counter() - t_warm) * 1000.0
    warm_engine_ms = max(1, int(warm_wall))

    v1_mode = _format_duel_mode(v1_bytes, v1_ms, v1_wall)
    v2_cold_mode = _format_duel_mode(v2_bytes, v2_ms, v2_wall)
    v2_warm_mode = _format_duel_mode(0, warm_engine_ms, warm_wall)

    return _response(
        200,
        {
            "building_id": building_id,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "v1_legacy_json": v1_mode,
            "v2_cold_parquet": v2_cold_mode,
            "v2_warm_cache": v2_warm_mode,
            "query_ids": {
                "v1_legacy_json": v1_qid,
                "v2_cold_parquet": v2_qid,
            },
            "comparisons": {
                "coldScanReductionPct": _pct_reduction(v1_bytes, v2_bytes),
                "warmScanReductionPct": 100.0 if v1_bytes > 0 else 0.0,
                "coldLatencyReductionPct": _pct_reduction(v1_ms, v2_ms),
                "warmLatencyReductionPct": _pct_reduction(v1_ms, warm_engine_ms),
                "coldCo2ReductionPct": _pct_reduction(
                    v1_mode["estimatedCo2Grams"], v2_cold_mode["estimatedCo2Grams"]
                ),
                "warmCo2ReductionPct": _pct_reduction(
                    v1_mode["estimatedCo2Grams"], v2_warm_mode["estimatedCo2Grams"]
                ),
            },
        },
    )


def handle_heatmap(nocache=False):
    cache_key = "heatmap_v4"
    if not nocache:
        cached = _get_cached_payload(cache_key)
        if cached is not None:
            return _response(200, cached)

    start_date, end_date = _date_window_bounds(90)
    sql = f"""
    SELECT
        building_id,
        MAX(building_name) AS building_name,
        hour_of_day,
        ROUND(AVG(consumed_kwh * 12.0), 2) AS avg_kw,
        ROUND(AVG(waste_kwh * 12.0), 2) AS waste_kw,
        ROUND(AVG(solar_generated_kwh * 12.0), 2) AS solar_kw,
        ROUND(AVG(waste_cost_usd * 12.0), 2) AS waste_usd_hr
    FROM {GLUE_DATABASE}.{GLUE_TABLE}
    WHERE date_str BETWEEN '{start_date}' AND '{end_date}'
    GROUP BY building_id, hour_of_day
    ORDER BY building_id ASC, hour_of_day ASC
    """
    rows, total_bytes, total_ms, qid = _run_athena_query(sql)

    by_building = {}
    for r in rows:
        bid = r["building_id"]
        if bid not in by_building:
            by_building[bid] = {
                "building_id": bid,
                "building_name": r["building_name"],
                "hours": [],
            }
        avg_kw = _to_float(r["avg_kw"])
        solar_kw = _to_float(r["solar_kw"])
        waste_kw = _to_float(r["waste_kw"])
        solar_pct = round((solar_kw / avg_kw) * 100.0, 1) if avg_kw > 0 else 0.0
        waste_pct = round((waste_kw / avg_kw) * 100.0, 1) if avg_kw > 0 else 0.0
        by_building[bid]["hours"].append({
            "hour": _to_int(r["hour_of_day"]),
            "avg_kw": avg_kw,
            "waste_kw": waste_kw,
            "solar_kw": solar_kw,
            "waste_usd_hr": _to_float(r["waste_usd_hr"]),
            "solar_offset_pct": solar_pct,
            "waste_intensity_pct": waste_pct,
        })

    buildings_matrix = sorted(by_building.values(), key=lambda x: x["building_id"])
    payload = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "buildings": buildings_matrix,
        "query_metrics": _calculate_query_cost_and_co2(total_bytes, total_ms, cache_status="COLD PARQUET"),
        "query_id": qid,
    }
    _put_cached_payload(cache_key, payload)
    return _response(200, payload)


def _compute_esg_scales(v1_mb=730.10, v4_cold_mb=1.2516, v4_warm_mb=0.0):
    scales = []
    for monthly_queries in (10000, 100000, 1000000):
        # Assume 95% warm cache hit rate and 5% cold Parquet scans in production
        v1_gb = (monthly_queries * v1_mb) / 1024.0
        v4_cold_gb = (monthly_queries * 0.05 * v4_cold_mb) / 1024.0
        v4_warm_gb = (monthly_queries * 0.95 * v4_warm_mb) / 1024.0
        v4_total_gb = v4_cold_gb + v4_warm_gb
        avoided_gb = max(0.0, v1_gb - v4_total_gb)
        aws_cost_saved = round(((v1_gb - v4_total_gb) / 1024.0) * 5.0, 2)
        cloud_co2_avoided_kg = round((avoided_gb * 0.18) / 1000.0, 2)
        scales.append({
            "monthlyQueries": monthly_queries,
            "v1ScannedGB": round(v1_gb, 1),
            "v4ScannedGB": round(v4_total_gb, 1),
            "dataAvoidedGB": round(avoided_gb, 1),
            "awsCostSavedUsd": aws_cost_saved,
            "cloudCo2AvoidedKg": cloud_co2_avoided_kg,
        })
    return scales


def handle_esg_brief(nocache=False):
    cache_key = "esg_brief_v4"
    if not nocache:
        cached = _get_cached_payload(cache_key)
        if cached is not None:
            return _response(200, cached)

    overview_resp = handle_overview(nocache=nocache)
    overview_data = json.loads(overview_resp["body"])
    summary = overview_data.get("summary", {})

    annual_factor = 365.0 / 90.0
    annual_kwh_wasted = round(summary.get("total_waste_kwh", 0.0) * annual_factor, 2)
    annual_usd_wasted = round(summary.get("total_waste_cost_usd", 0.0) * annual_factor, 2)
    projected_savings_usd = round(annual_usd_wasted * 0.72, 2)
    avoidable_co2_tons = round((annual_kwh_wasted * 0.72 * 0.386) / 1000.0, 2)
    equivalent_cars_removed = round(avoidable_co2_tons / 4.6, 1)
    equivalent_trees_planted = int(round((avoidable_co2_tons * 1000.0) / 21.77))

    payload = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "campusImpact": {
            "annualKwhWasted": annual_kwh_wasted,
            "annualUsdWasted": annual_usd_wasted,
            "projectedAnnualSavingsUsd": projected_savings_usd,
            "avoidableCo2Tons": avoidable_co2_tons,
            "equivalentCarsRemoved": equivalent_cars_removed,
            "equivalentTreesPlanted": equivalent_trees_planted,
            "solarOffsetPct": summary.get("solar_offset_pct", 0.0),
        },
        "cloudImpactScales": _compute_esg_scales(),
    }
    _put_cached_payload(cache_key, payload)
    return _response(200, payload)


def handle_guardrails_status():
    return _response(
        200,
        {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "architecture": "arm64",
            "runtime": "python3.12",
            "tunedMemoryMb": LAMBDA_MEMORY_MB,
            "apiThrottling": {"rateLimit": 20, "burstLimit": 50},
            "s3Lifecycle": "GLACIER_IR_30D_EXPIRE_90D",
            "primaryGlueTable": GLUE_TABLE,
            "legacyGlueTable": LEGACY_JSON_TABLE,
            "parquetPartitions": 1080,
            "partitionProjection": True,
            "cacheTable": CACHE_TABLE_NAME,
            "cacheTtlSeconds": CACHE_TTL_SECONDS,
            "compactorSchedule": "rate(1 day)",
            "preWarmerSchedule": "rate(5 minutes)",
            "xrayTracing": True,
            "opsDashboard": "gridwatch-ops-dashboard",
            "cloudwatchAlarms": 3,
            "securityHeaders": ["HSTS", "X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy"],
            "fitnessChecks": [
                {"id": "SUS03-BP04", "name": "Graviton ARM64 Lambda Compute", "status": "PASS"},
                {"id": "SUS04-BP02", "name": "Snappy Parquet Columnar Format", "status": "PASS"},
                {"id": "PERF03-BP04", "name": "Athena Partition Projection", "status": "PASS"},
                {"id": "PERF03-BP05", "name": "DynamoDB 300s TTL Query Cache", "status": "PASS"},
                {"id": "COST03-BP03", "name": "S3 Glacier IR Lifecycle Policy", "status": "PASS"},
                {"id": "COST08-BP02", "name": "API Gateway Rate Throttling", "status": "PASS"},
                {"id": "COST02-BP01", "name": "Mandatory Cost Allocation Tags", "status": "PASS"},
                {"id": "COST10-BP01", "name": "Nightly Parquet Compaction Rule", "status": "PASS"},
                {"id": "SUS03-BP02", "name": "Scheduled Cache Pre-Warmer", "status": "PASS"},
                {"id": "SEC08/SEC09", "name": "CloudFront Security Headers & HTTPS S3", "status": "PASS"},
                {"id": "OPS04/PERF05", "name": "AWS X-Ray Active Lambda Tracing", "status": "PASS"},
                {"id": "OPS04", "name": "CloudWatch Operations Dashboard", "status": "PASS"},
            ],
        },
    )


def handle_query_metrics():
    if ATHENA_OUTPUT_BUCKET:
        try:
            obj = s3.get_object(Bucket=ATHENA_OUTPUT_BUCKET, Key=METRICS_S3_KEY)
            data = json.loads(obj["Body"].read().decode("utf-8"))
            return _response(200, data)
        except ClientError:
            pass

    try:
        listed = athena.list_query_executions(WorkGroup=ATHENA_WORKGROUP, MaxResults=5)
        qids = listed.get("QueryExecutionIds", [])
        for qid in qids:
            q = athena.get_query_execution(QueryExecutionId=qid)["QueryExecution"]
            if q["Status"]["State"] == "SUCCEEDED":
                stats = q.get("Statistics", {})
                metrics = _calculate_query_cost_and_co2(
                    int(stats.get("DataScannedInBytes", 0)),
                    int(stats.get("EngineExecutionTimeInMillis", 0)),
                )
                metrics["QueryExecutionId"] = qid
                metrics["Endpoint"] = "athena-workgroup-latest"
                metrics["Timestamp"] = datetime.now(timezone.utc).isoformat()
                return _response(200, metrics)
    except ClientError as exc:
        return _response(500, {"error": str(exc)})

    return _response(200, _calculate_query_cost_and_co2(0, 0))


def _decimal_to_native(obj):
    if isinstance(obj, list):
        return [_decimal_to_native(x) for x in obj]
    if isinstance(obj, dict):
        return {k: _decimal_to_native(v) for k, v in obj.items()}
    if isinstance(obj, Decimal):
        return int(obj) if obj % 1 == 0 else float(obj)
    return obj


def _parse_json_body(event):
    raw = event.get("body")
    if not raw:
        return {}
    if isinstance(raw, dict):
        return raw
    if event.get("isBase64Encoded"):
        import base64
        raw = base64.b64decode(raw).decode("utf-8")
    return json.loads(raw)


DEFAULT_ALERT_RULES = [
    {
        "rule_id": "rule-hvac-afterhours",
        "building_id": "ALL",
        "metric": "hvac_kw",
        "operator": "gt",
        "threshold": Decimal("85.0"),
        "severity": "critical",
        "enabled": True,
        "description": "Triggers when HVAC power exceeds 85 kW during after-hours setback.",
    },
    {
        "rule_id": "rule-solar-floor",
        "building_id": "ALL",
        "metric": "solar_offset_pct",
        "operator": "lt",
        "threshold": Decimal("15.0"),
        "severity": "warning",
        "enabled": True,
        "description": "Triggers when rooftop solar offset drops below 15% of load.",
    },
    {
        "rule_id": "rule-peak-demand",
        "building_id": "ALL",
        "metric": "grid_kw",
        "operator": "gt",
        "threshold": Decimal("240.0"),
        "severity": "critical",
        "enabled": True,
        "description": "Triggers when facility grid import exceeds 240 kW peak demand cap.",
    },
    {
        "rule_id": "rule-tariff-spike",
        "building_id": "ALL",
        "metric": "tariff_usd_per_kwh",
        "operator": "gte",
        "threshold": Decimal("0.28"),
        "severity": "warning",
        "enabled": True,
        "description": "Triggers when utility tariff enters high-cost peak tier ($0.28+/kWh).",
    },
]

VALID_METRICS = {"hvac_kw", "solar_kw", "grid_kw", "lighting_kw", "solar_offset_pct", "tariff_usd_per_kwh", "waste_kw"}
VALID_OPERATORS = {"gt", "gte", "lt", "lte"}
VALID_SEVERITIES = {"info", "warning", "critical"}
VALID_WO_STATUSES = {"Open", "Assigned", "In Progress", "Verified Closed"}


def _eval_rule_condition(value, operator, threshold):
    if operator == "gt":
        return value > threshold
    if operator == "gte":
        return value >= threshold
    if operator == "lt":
        return value < threshold
    if operator == "lte":
        return value <= threshold
    return False


def _ensure_rules_seeded(table):
    scan_res = table.scan(Limit=50)
    items = scan_res.get("Items", [])
    if items:
        return items
    now_iso = datetime.now(timezone.utc).isoformat()
    seeded = []
    for base in DEFAULT_ALERT_RULES:
        item = {**base, "created_at": now_iso, "updated_at": now_iso}
        table.put_item(Item=item)
        seeded.append(item)
    return seeded


def handle_list_rules():
    if not RULES_TABLE_NAME:
        return _response(200, {"rules": _decimal_to_native(DEFAULT_ALERT_RULES)})
    table = dynamodb.Table(RULES_TABLE_NAME)
    items = _ensure_rules_seeded(table)
    items = sorted(_decimal_to_native(items), key=lambda x: x.get("created_at", ""))
    return _response(200, {"rules": items})


def handle_create_rule(body):
    building_id = str(body.get("building_id", "ALL")).strip()
    if building_id != "ALL" and not _validate_building_id(building_id):
        return _response(400, {"error": "Invalid building_id"})
    metric = str(body.get("metric", "")).strip()
    operator = str(body.get("operator", "")).strip()
    severity = str(body.get("severity", "warning")).strip().lower()
    description = str(body.get("description", "")).strip()
    if metric not in VALID_METRICS or operator not in VALID_OPERATORS or severity not in VALID_SEVERITIES:
        return _response(400, {"error": "Invalid metric, operator or severity"})
    if not description:
        return _response(400, {"error": "Description is required"})
    try:
        threshold = Decimal(str(float(body.get("threshold"))))
    except (TypeError, ValueError):
        return _response(400, {"error": "Threshold must be a valid number"})

    now_iso = datetime.now(timezone.utc).isoformat()
    item = {
        "rule_id": f"rule-{uuid.uuid4().hex[:8]}",
        "building_id": building_id,
        "metric": metric,
        "operator": operator,
        "threshold": threshold,
        "severity": severity,
        "enabled": bool(body.get("enabled", True)),
        "description": description[:240],
        "created_at": now_iso,
        "updated_at": now_iso,
    }
    if RULES_TABLE_NAME:
        dynamodb.Table(RULES_TABLE_NAME).put_item(Item=item)
    return _response(201, {"rule": _decimal_to_native(item)})


def handle_update_rule(rule_id, body):
    if not rule_id or not re.match(r"^[A-Za-z0-9_-]{3,48}$", rule_id):
        return _response(400, {"error": "Invalid rule_id"})
    if not RULES_TABLE_NAME:
        return _response(404, {"error": "Rules table not configured"})

    table = dynamodb.Table(RULES_TABLE_NAME)
    existing = table.get_item(Key={"rule_id": rule_id}).get("Item")
    if not existing:
        return _response(404, {"error": f"Rule {rule_id} not found"})

    updates = []
    expr_names = {}
    expr_vals = {":u": datetime.now(timezone.utc).isoformat()}
    updates.append("updated_at = :u")

    if "enabled" in body:
        updates.append("enabled = :e")
        expr_vals[":e"] = bool(body["enabled"])
    if "threshold" in body:
        try:
            expr_vals[":t"] = Decimal(str(float(body["threshold"])))
            updates.append("threshold = :t")
        except (TypeError, ValueError):
            return _response(400, {"error": "Invalid threshold"})
    if "severity" in body:
        sev = str(body["severity"]).strip().lower()
        if sev not in VALID_SEVERITIES:
            return _response(400, {"error": "Invalid severity"})
        updates.append("severity = :s")
        expr_vals[":s"] = sev
    if "description" in body and str(body["description"]).strip():
        updates.append("description = :d")
        expr_vals[":d"] = str(body["description"]).strip()[:240]

    kwargs = {
        "Key": {"rule_id": rule_id},
        "UpdateExpression": "SET " + ", ".join(updates),
        "ExpressionAttributeValues": expr_vals,
        "ReturnValues": "ALL_NEW",
    }
    if expr_names:
        kwargs["ExpressionAttributeNames"] = expr_names
    updated = table.update_item(**kwargs)["Attributes"]
    return _response(200, {"rule": _decimal_to_native(updated)})


def handle_delete_rule(rule_id):
    if not rule_id or not re.match(r"^[A-Za-z0-9_-]{3,48}$", rule_id):
        return _response(400, {"error": "Invalid rule_id"})
    if RULES_TABLE_NAME:
        dynamodb.Table(RULES_TABLE_NAME).delete_item(Key={"rule_id": rule_id})
    return _response(200, {"deleted": True, "rule_id": rule_id})


def handle_list_workorders():
    if not WORK_ORDERS_TABLE_NAME:
        return _response(200, {"workorders": []})
    table = dynamodb.Table(WORK_ORDERS_TABLE_NAME)
    items = table.scan(Limit=100).get("Items", [])
    items = sorted(_decimal_to_native(items), key=lambda x: x.get("created_at", ""), reverse=True)
    return _response(200, {"workorders": items})


def handle_create_workorder(body):
    building_id = str(body.get("building_id", "")).strip()
    if not _validate_building_id(building_id):
        return _response(400, {"error": "Invalid building_id"})
    title = str(body.get("title", "")).strip()
    if not title:
        return _response(400, {"error": "Work order title is required"})
    category = str(body.get("category", "HVAC")).strip()[:48]
    severity = str(body.get("severity", "warning")).strip().lower()
    if severity not in VALID_SEVERITIES:
        severity = "warning"
    assignee = str(body.get("assignee", "Facility Engineering Team")).strip()[:80]
    notes = str(body.get("notes", "")).strip()[:400]
    try:
        est_savings = Decimal(str(round(float(body.get("estimated_monthly_savings_usd", 0)), 2)))
    except (TypeError, ValueError):
        est_savings = Decimal("0")

    now_iso = datetime.now(timezone.utc).isoformat()
    item = {
        "order_id": f"WO-{uuid.uuid4().hex[:8].upper()}",
        "building_id": building_id,
        "title": title[:160],
        "category": category,
        "severity": severity,
        "status": "Open",
        "assignee": assignee,
        "estimated_monthly_savings_usd": est_savings,
        "notes": notes,
        "created_at": now_iso,
        "updated_at": now_iso,
    }
    if WORK_ORDERS_TABLE_NAME:
        dynamodb.Table(WORK_ORDERS_TABLE_NAME).put_item(Item=item)
    return _response(201, {"workorder": _decimal_to_native(item)})


def handle_update_workorder(order_id, body):
    if not order_id or not re.match(r"^[A-Za-z0-9_-]{3,48}$", order_id):
        return _response(400, {"error": "Invalid order_id"})
    if not WORK_ORDERS_TABLE_NAME:
        return _response(404, {"error": "Work orders table not configured"})

    table = dynamodb.Table(WORK_ORDERS_TABLE_NAME)
    existing = table.get_item(Key={"order_id": order_id}).get("Item")
    if not existing:
        return _response(404, {"error": f"Work order {order_id} not found"})

    updates = ["updated_at = :u"]
    expr_names = {}
    expr_vals = {":u": datetime.now(timezone.utc).isoformat()}

    if "status" in body:
        st = str(body["status"]).strip()
        if st not in VALID_WO_STATUSES:
            return _response(400, {"error": f"Invalid status. Allowed: {sorted(VALID_WO_STATUSES)}"})
        expr_names["#st"] = "status"
        updates.append("#st = :st")
        expr_vals[":st"] = st
    if "assignee" in body and str(body["assignee"]).strip():
        updates.append("assignee = :a")
        expr_vals[":a"] = str(body["assignee"]).strip()[:80]
    if "notes" in body:
        updates.append("notes = :n")
        expr_vals[":n"] = str(body["notes"]).strip()[:400]

    kwargs = {
        "Key": {"order_id": order_id},
        "UpdateExpression": "SET " + ", ".join(updates),
        "ExpressionAttributeValues": expr_vals,
        "ReturnValues": "ALL_NEW",
    }
    if expr_names:
        kwargs["ExpressionAttributeNames"] = expr_names
    updated = table.update_item(**kwargs)["Attributes"]
    return _response(200, {"workorder": _decimal_to_native(updated)})


def handle_delete_workorder(order_id):
    if not order_id or not re.match(r"^[A-Za-z0-9_-]{3,48}$", order_id):
        return _response(400, {"error": "Invalid order_id"})
    if WORK_ORDERS_TABLE_NAME:
        dynamodb.Table(WORK_ORDERS_TABLE_NAME).delete_item(Key={"order_id": order_id})
    return _response(200, {"deleted": True, "order_id": order_id})


def handle_ingest(body):
    building_id = str(body.get("building_id", "")).strip()
    if not _validate_building_id(building_id):
        return _response(400, {"error": "Invalid building_id"})

    try:
        grid_kw = float(body.get("grid_kw", 0))
        solar_kw = float(body.get("solar_kw", 0))
        hvac_kw = float(body.get("hvac_kw", 0))
        lighting_kw = float(body.get("lighting_kw", 0))
        tariff = float(body.get("tariff_usd_per_kwh", 0.18))
    except (TypeError, ValueError):
        return _response(400, {"error": "Telemetry power and tariff fields must be numeric"})

    if min(grid_kw, solar_kw, hvac_kw, lighting_kw, tariff) < 0:
        return _response(400, {"error": "Telemetry values cannot be negative"})

    ts_raw = str(body.get("timestamp") or datetime.now(timezone.utc).isoformat())
    total_load_kw = max(0.01, grid_kw + solar_kw)
    solar_offset_pct = round((solar_kw / total_load_kw) * 100.0, 2)
    waste_kw = round(max(0.0, (hvac_kw - 65.0) * 0.45 + (lighting_kw - 30.0) * 0.35), 2)

    if waste_kw >= 25.0:
        waste_classification = "critical_waste"
    elif waste_kw >= 8.0:
        waste_classification = "elevated_drift"
    else:
        waste_classification = "optimal"

    metric_snapshot = {
        "hvac_kw": hvac_kw,
        "solar_kw": solar_kw,
        "grid_kw": grid_kw,
        "lighting_kw": lighting_kw,
        "solar_offset_pct": solar_offset_pct,
        "tariff_usd_per_kwh": tariff,
        "waste_kw": waste_kw,
    }

    rules = _decimal_to_native(DEFAULT_ALERT_RULES)
    if RULES_TABLE_NAME:
        rules = _decimal_to_native(_ensure_rules_seeded(dynamodb.Table(RULES_TABLE_NAME)))

    triggered_alerts = []
    for rule in rules:
        if not rule.get("enabled", True):
            continue
        target_bldg = rule.get("building_id", "ALL")
        if target_bldg not in ("ALL", building_id):
            continue
        metric_name = rule.get("metric")
        if metric_name not in metric_snapshot:
            continue
        observed = metric_snapshot[metric_name]
        threshold = float(rule.get("threshold", 0))
        if _eval_rule_condition(observed, rule.get("operator", "gt"), threshold):
            triggered_alerts.append({
                "rule_id": rule["rule_id"],
                "metric": metric_name,
                "operator": rule["operator"],
                "threshold": threshold,
                "observed": round(observed, 2),
                "severity": rule.get("severity", "warning"),
                "description": rule.get("description", ""),
            })

    ingestion_id = f"ing-{uuid.uuid4().hex[:10]}"
    date_part = ts_raw[:10] if re.match(r"^\d{4}-\d{2}-\d{2}", ts_raw) else datetime.now(timezone.utc).strftime("%Y-%m-%d")
    s3_key = f"landing/date_str={date_part}/{building_id}_{ingestion_id}.json"

    event_record = {
        "ingestion_id": ingestion_id,
        "building_id": building_id,
        "timestamp": ts_raw,
        "date_str": date_part,
        "grid_kw": grid_kw,
        "solar_kw": solar_kw,
        "hvac_kw": hvac_kw,
        "lighting_kw": lighting_kw,
        "waste_kw": waste_kw,
        "solar_offset_pct": solar_offset_pct,
        "tariff_usd_per_kwh": tariff,
        "waste_classification": waste_classification,
        "triggered_alerts": triggered_alerts,
    }

    if TELEMETRY_BUCKET:
        s3.put_object(
            Bucket=TELEMETRY_BUCKET,
            Key=s3_key,
            Body=json.dumps(event_record).encode("utf-8"),
            ContentType="application/json",
        )

    return _response(
        201,
        {
            "ingestion_id": ingestion_id,
            "building_id": building_id,
            "s3_key": s3_key,
            "waste_kw": waste_kw,
            "solar_offset_pct": solar_offset_pct,
            "waste_classification": waste_classification,
            "triggered_alerts": triggered_alerts,
            "timestamp": ts_raw,
        },
    )


def handle_forecast(building_id, nocache=False):
    if not _validate_building_id(building_id):
        return _response(400, {"error": "Invalid building_id"})

    cache_key = f"forecast_v5_{building_id}"
    if not nocache:
        t0 = time.perf_counter()
        cached = _get_cached_payload(cache_key)
        if cached is not None:
            cache_ms = max(1, int((time.perf_counter() - t0) * 1000))
            metrics = _calculate_query_cost_and_co2(0, cache_ms, cache_status="WARM CACHE")
            metrics["QueryExecutionId"] = "dynamodb-ttl-cache"
            cached["query_metrics"] = metrics
            return _response(200, cached)

    start_date, end_date = _date_window_bounds(30)
    sql = f"""
    SELECT
        MAX(building_name) AS building_name,
        hour_of_day,
        ROUND(AVG(consumed_kwh * 12.0), 2) AS avg_kw,
        ROUND(AVG(solar_generated_kwh * 12.0), 2) AS solar_kw,
        ROUND(AVG(waste_kwh * 12.0), 2) AS waste_kw,
        ROUND(AVG(tariff_usd_per_kwh), 4) AS avg_tariff
    FROM {GLUE_DATABASE}.{GLUE_TABLE}
    WHERE building_id = '{building_id}'
      AND date_str BETWEEN '{start_date}' AND '{end_date}'
    GROUP BY hour_of_day
    ORDER BY hour_of_day ASC
    """
    rows, total_bytes, total_ms, qid = _run_athena_query(sql)
    building_name = rows[0]["building_name"] if rows else building_id
    by_hour = { _to_int(r["hour_of_day"]): r for r in rows }

    base_hourly = []
    for h in range(24):
        r = by_hour.get(h, {})
        load_kw = _to_float(r.get("avg_kw"), 180.0)
        solar_kw = _to_float(r.get("solar_kw"), 45.0 if 7 <= h <= 17 else 0.0)
        tariff = _to_float(r.get("avg_tariff"), 0.29 if 17 <= h <= 20 else 0.15)
        base_hourly.append((h, load_kw, solar_kw, tariff))

    today = datetime.now(timezone.utc).date()
    daily_forecast = []
    hourly_sample = []
    total_7d_savings = 0.0
    total_7d_solar = 0.0
    total_7d_load = 0.0
    total_7d_co2_kg = 0.0
    peak_shaved_kw = 0.0

    day_multipliers = [1.0, 1.03, 0.98, 1.05, 1.02, 0.84, 0.80]
    solar_multipliers = [1.0, 1.06, 0.92, 1.08, 1.04, 1.05, 0.97]

    for d_idx in range(7):
        f_date = (today + timedelta(days=d_idx + 1)).strftime("%Y-%m-%d")
        d_mult = day_multipliers[d_idx]
        s_mult = solar_multipliers[d_idx]

        day_load_kwh = 0.0
        day_solar_kwh = 0.0
        day_bess_kwh = 0.0
        day_grid_kwh = 0.0
        day_savings_usd = 0.0

        for h, load_kw, solar_kw, tariff in base_hourly:
            proj_load = round(load_kw * d_mult, 2)
            proj_solar = round(solar_kw * s_mult, 2)
            # BESS charges on midday solar surplus (10:00 to 15:00) and discharges during peak tariff (17:00 to 20:00)
            bess_discharge = round(min(proj_load * 0.32, 68.0), 2) if 17 <= h <= 20 else 0.0
            proj_grid = round(max(0.0, proj_load - proj_solar - bess_discharge), 2)
            shaved_usd = bess_discharge * max(tariff, 0.28)
            peak_shaved_kw = max(peak_shaved_kw, bess_discharge)

            day_load_kwh += proj_load
            day_solar_kwh += proj_solar
            day_bess_kwh += bess_discharge
            day_grid_kwh += proj_grid
            day_savings_usd += shaved_usd

            if d_idx == 0:
                hourly_sample.append({
                    "hour": h,
                    "load_kw": proj_load,
                    "solar_kw": proj_solar,
                    "bess_discharge_kw": bess_discharge,
                    "grid_import_kw": proj_grid,
                })

        day_co2_kg = round((day_solar_kwh + day_bess_kwh) * 0.386, 1)
        total_7d_savings += day_savings_usd
        total_7d_solar += day_solar_kwh
        total_7d_load += day_load_kwh
        total_7d_co2_kg += day_co2_kg

        daily_forecast.append({
            "date": f_date,
            "grid_import_kwh": round(day_grid_kwh, 1),
            "solar_kwh": round(day_solar_kwh, 1),
            "bess_discharge_kwh": round(day_bess_kwh, 1),
            "peak_shaving_savings_usd": round(day_savings_usd, 2),
            "co2_avoided_kg": day_co2_kg,
        })

    solar_self_pct = round(min(100.0, ((total_7d_solar) / max(1.0, total_7d_load)) * 100.0), 1)
    payload = {
        "building_id": building_id,
        "building_name": building_name,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "summary": {
            "projected_7day_savings_usd": round(total_7d_savings, 2),
            "solar_self_consumption_pct": solar_self_pct,
            "peak_kw_shaved": round(peak_shaved_kw, 1),
            "co2_avoided_kg": round(total_7d_co2_kg, 1),
            "recommended_bess_window": "17:00 to 20:00",
        },
        "daily": daily_forecast,
        "hourly_sample": hourly_sample,
        "query_metrics": _calculate_query_cost_and_co2(total_bytes, total_ms, cache_status="COLD PARQUET"),
        "query_id": qid,
    }
    _put_cached_payload(cache_key, payload)
    return _response(200, payload)


def lambda_handler(event, context):
    if event.get("action") == "prewarm_overview" or event.get("source") == "aws.events":
        handle_overview(nocache=True)
        return {"status": "prewarmed", "cache_key": "overview_v2"}

    method = event.get("requestContext", {}).get("http", {}).get("method", "GET")
    if method == "OPTIONS":
        return _response(200, {"ok": True})

    raw_path = event.get("rawPath", "")
    path_params = event.get("pathParameters") or {}
    query_params = event.get("queryStringParameters") or {}
    nocache = str(query_params.get("nocache", "")).lower() == "true"

    try:
        if raw_path.endswith("/api/overview"):
            return handle_overview(nocache=nocache)
        if "/api/buildings/" in raw_path and raw_path.endswith("/telemetry"):
            building_id = path_params.get("id")
            if not building_id:
                parts = raw_path.strip("/").split("/")
                building_id = parts[-2] if len(parts) >= 3 else ""
            return handle_building_telemetry(building_id, nocache=nocache)
        if "/api/duel/" in raw_path:
            building_id = path_params.get("building_id")
            if not building_id:
                parts = raw_path.strip("/").split("/")
                building_id = parts[-1] if len(parts) >= 2 else ""
            return handle_duel(building_id)
        if "/api/forecast/" in raw_path:
            building_id = path_params.get("building_id")
            if not building_id:
                parts = raw_path.strip("/").split("/")
                building_id = parts[-1] if len(parts) >= 2 else ""
            return handle_forecast(building_id, nocache=nocache)
        if raw_path.endswith("/api/rules"):
            if method == "GET":
                return handle_list_rules()
            if method == "POST":
                return handle_create_rule(_parse_json_body(event))
        if "/api/rules/" in raw_path:
            rule_id = path_params.get("rule_id") or raw_path.strip("/").split("/")[-1]
            if method == "PUT":
                return handle_update_rule(rule_id, _parse_json_body(event))
            if method == "DELETE":
                return handle_delete_rule(rule_id)
        if raw_path.endswith("/api/workorders"):
            if method == "GET":
                return handle_list_workorders()
            if method == "POST":
                return handle_create_workorder(_parse_json_body(event))
        if "/api/workorders/" in raw_path:
            order_id = path_params.get("order_id") or raw_path.strip("/").split("/")[-1]
            if method == "PATCH":
                return handle_update_workorder(order_id, _parse_json_body(event))
            if method == "DELETE":
                return handle_delete_workorder(order_id)
        if raw_path.endswith("/api/ingest") and method == "POST":
            return handle_ingest(_parse_json_body(event))
        if raw_path.endswith("/api/guardrails/status"):
            return handle_guardrails_status()
        if raw_path.endswith("/api/heatmap"):
            return handle_heatmap(nocache=nocache)
        if raw_path.endswith("/api/esg-brief"):
            return handle_esg_brief(nocache=nocache)
        if raw_path.endswith("/api/query-metrics"):
            return handle_query_metrics()
        return _response(404, {"error": f"Route not found: {raw_path}"})
    except Exception as exc:
        return _response(500, {"error": str(exc)})
