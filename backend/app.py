import json
import os
import re
import time
from datetime import datetime, timezone
import boto3
from botocore.exceptions import ClientError

athena = boto3.client("athena")
s3 = boto3.client("s3")

GLUE_DATABASE = os.environ.get("GLUE_DATABASE", "gridwatch_db")
GLUE_TABLE = os.environ.get("GLUE_TABLE", "smart_meter_telemetry")
ATHENA_WORKGROUP = os.environ.get("ATHENA_WORKGROUP", "gridwatch-workgroup")
ATHENA_OUTPUT_BUCKET = os.environ.get("ATHENA_OUTPUT_BUCKET", "")
METRICS_S3_KEY = "latest-query-metrics.json"

CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Requested-With",
    "Access-Control-Allow-Methods": "GET,OPTIONS",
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


def _calculate_query_cost_and_co2(data_scanned_bytes, exec_time_ms):
    tb_scanned = data_scanned_bytes / (1024 ** 4)
    gb_scanned = data_scanned_bytes / (1024 ** 3)
    estimated_cost_usd = round(tb_scanned * 5.0, 6)
    exec_seconds = exec_time_ms / 1000.0
    estimated_co2_grams = round((gb_scanned * 0.18) + (exec_seconds * 0.04), 4)
    return {
        "DataScannedInBytes": data_scanned_bytes,
        "DataScannedMB": round(data_scanned_bytes / (1024 ** 2), 2),
        "EngineExecutionTimeInMillis": exec_time_ms,
        "EstimatedQueryCostUSD": estimated_cost_usd,
        "EstimatedCO2Grams": estimated_co2_grams,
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
        time.sleep(0.35)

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


def handle_overview():
    buildings_sql = f"""
    SELECT
        building_id,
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
        COUNT(CASE WHEN anomaly_severity = 'warning' THEN 1 END) AS warning_count
    FROM {GLUE_DATABASE}.{GLUE_TABLE}
    GROUP BY building_id
    ORDER BY waste_kwh DESC
    """

    daily_sql = f"""
    SELECT
        date_str,
        ROUND(SUM(consumed_kwh), 2) AS consumed_kwh,
        ROUND(SUM(solar_generated_kwh), 2) AS solar_generated_kwh,
        ROUND(SUM(waste_kwh), 2) AS waste_kwh,
        ROUND(SUM(waste_cost_usd), 2) AS waste_cost_usd
    FROM {GLUE_DATABASE}.{GLUE_TABLE}
    GROUP BY date_str
    ORDER BY date_str ASC
    """

    anomalies_sql = f"""
    SELECT
        building_id,
        MAX(building_name) AS building_name,
        anomaly_type,
        MAX(anomaly_severity) AS severity,
        COUNT(*) AS occurrences,
        ROUND(SUM(waste_kwh), 2) AS waste_kwh,
        ROUND(SUM(waste_cost_usd), 2) AS waste_cost_usd,
        MAX(timestamp) AS last_seen
    FROM {GLUE_DATABASE}.{GLUE_TABLE}
    WHERE anomaly_type != 'none'
    GROUP BY building_id, anomaly_type
    ORDER BY waste_cost_usd DESC
    LIMIT 25
    """

    b_rows, b_bytes, b_ms, b_qid = _run_athena_query(buildings_sql)
    d_rows, d_bytes, d_ms, _ = _run_athena_query(daily_sql)
    a_rows, a_bytes, a_ms, _ = _run_athena_query(anomalies_sql)

    total_bytes = b_bytes + d_bytes + a_bytes
    total_ms = b_ms + d_ms + a_ms
    metrics = _calculate_query_cost_and_co2(total_bytes, total_ms)
    metrics["QueryExecutionId"] = b_qid
    metrics["Endpoint"] = "/api/overview"
    metrics["Timestamp"] = datetime.now(timezone.utc).isoformat()
    _save_latest_metrics(metrics)

    buildings = []
    total_consumed = 0.0
    total_solar = 0.0
    total_waste = 0.0
    total_hvac_waste = 0.0
    total_cost = 0.0
    total_waste_cost = 0.0
    total_peak_tariff = 0.0
    total_anomalies = 0

    for row in b_rows:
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

    daily_series = [
        {
            "date": r["date_str"],
            "consumed_kwh": _to_float(r["consumed_kwh"]),
            "solar_generated_kwh": _to_float(r["solar_generated_kwh"]),
            "waste_kwh": _to_float(r["waste_kwh"]),
            "waste_cost_usd": _to_float(r["waste_cost_usd"]),
        }
        for r in d_rows
    ]

    anomalies = []
    for r in a_rows:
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
            "building_id": r["building_id"],
            "building_name": r["building_name"],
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

    solar_offset_pct = round((total_solar / total_consumed) * 100.0, 1) if total_consumed > 0 else 0.0

    return _response(
        200,
        {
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
            "anomalies": anomalies,
            "query_metrics": metrics,
        },
    )


def handle_building_telemetry(building_id):
    if not re.match(r"^[A-Za-z0-9_-]{2,32}$", building_id):
        return _response(400, {"error": "Invalid building ID format."})

    daily_sql = f"""
    SELECT
        date_str,
        ROUND(SUM(consumed_kwh), 2) AS consumed_kwh,
        ROUND(SUM(solar_generated_kwh), 2) AS solar_generated_kwh,
        ROUND(SUM(waste_kwh), 2) AS waste_kwh,
        ROUND(SUM(hvac_kwh), 2) AS hvac_kwh,
        ROUND(SUM(lighting_kwh), 2) AS lighting_kwh,
        ROUND(SUM(chiller_kwh), 2) AS chiller_kwh,
        ROUND(SUM(ev_charger_kwh), 2) AS ev_charger_kwh,
        ROUND(SUM(waste_cost_usd), 2) AS waste_cost_usd
    FROM {GLUE_DATABASE}.{GLUE_TABLE}
    WHERE building_id = '{building_id}'
    GROUP BY date_str
    ORDER BY date_str ASC
    """

    hourly_sql = f"""
    SELECT
        hour_of_day,
        ROUND(AVG(consumed_kwh), 2) AS avg_consumed_kwh,
        ROUND(AVG(solar_generated_kwh), 2) AS avg_solar_kwh,
        ROUND(AVG(waste_kwh), 2) AS avg_waste_kwh
    FROM {GLUE_DATABASE}.{GLUE_TABLE}
    WHERE building_id = '{building_id}'
    GROUP BY hour_of_day
    ORDER BY hour_of_day ASC
    """

    anom_sql = f"""
    SELECT
        anomaly_type,
        MAX(anomaly_severity) AS severity,
        COUNT(*) AS occurrences,
        ROUND(SUM(waste_kwh), 2) AS waste_kwh,
        ROUND(SUM(waste_cost_usd), 2) AS waste_cost_usd,
        MAX(timestamp) AS last_seen
    FROM {GLUE_DATABASE}.{GLUE_TABLE}
    WHERE building_id = '{building_id}' AND anomaly_type != 'none'
    GROUP BY anomaly_type
    ORDER BY waste_cost_usd DESC
    """

    d_rows, d_bytes, d_ms, d_qid = _run_athena_query(daily_sql)
    h_rows, h_bytes, h_ms, _ = _run_athena_query(hourly_sql)
    a_rows, a_bytes, a_ms, _ = _run_athena_query(anom_sql)

    total_bytes = d_bytes + h_bytes + a_bytes
    total_ms = d_ms + h_ms + a_ms
    metrics = _calculate_query_cost_and_co2(total_bytes, total_ms)
    metrics["QueryExecutionId"] = d_qid
    metrics["Endpoint"] = f"/api/buildings/{building_id}/telemetry"
    metrics["Timestamp"] = datetime.now(timezone.utc).isoformat()
    _save_latest_metrics(metrics)

    if not d_rows:
        return _response(404, {"error": f"No telemetry found for building {building_id}."})

    total_consumed = sum(_to_float(r["consumed_kwh"]) for r in d_rows)
    total_solar = sum(_to_float(r["solar_generated_kwh"]) for r in d_rows)
    total_waste = sum(_to_float(r["waste_kwh"]) for r in d_rows)
    total_waste_cost = sum(_to_float(r["waste_cost_usd"]) for r in d_rows)

    equipment_totals = {
        "hvac_kwh": round(sum(_to_float(r["hvac_kwh"]) for r in d_rows), 2),
        "lighting_kwh": round(sum(_to_float(r["lighting_kwh"]) for r in d_rows), 2),
        "chiller_kwh": round(sum(_to_float(r["chiller_kwh"]) for r in d_rows), 2),
        "ev_charger_kwh": round(sum(_to_float(r["ev_charger_kwh"]) for r in d_rows), 2),
    }

    daily_series = [
        {
            "date": r["date_str"],
            "consumed_kwh": _to_float(r["consumed_kwh"]),
            "solar_generated_kwh": _to_float(r["solar_generated_kwh"]),
            "waste_kwh": _to_float(r["waste_kwh"]),
            "waste_cost_usd": _to_float(r["waste_cost_usd"]),
        }
        for r in d_rows
    ]

    hourly_profile = [
        {
            "hour": _to_int(r["hour_of_day"]),
            "avg_consumed_kwh": _to_float(r["avg_consumed_kwh"]),
            "avg_solar_kwh": _to_float(r["avg_solar_kwh"]),
            "avg_waste_kwh": _to_float(r["avg_waste_kwh"]),
        }
        for r in h_rows
    ]

    anomalies = []
    for r in a_rows:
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

    return _response(
        200,
        {
            "building_id": building_id,
            "summary": {
                "consumed_kwh": round(total_consumed, 2),
                "solar_generated_kwh": round(total_solar, 2),
                "waste_kwh": round(total_waste, 2),
                "waste_cost_usd": round(total_waste_cost, 2),
                "solar_offset_pct": round((total_solar / total_consumed) * 100.0, 1) if total_consumed > 0 else 0.0,
                "anomaly_count": sum(a["occurrences"] for a in anomalies),
            },
            "equipment_breakdown": equipment_totals,
            "daily_series": daily_series[-30:],
            "hourly_profile": hourly_profile,
            "anomalies": anomalies,
            "query_metrics": metrics,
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


def lambda_handler(event, context):
    method = event.get("requestContext", {}).get("http", {}).get("method", "GET")
    if method == "OPTIONS":
        return _response(200, {"ok": True})

    raw_path = event.get("rawPath", "")
    path_params = event.get("pathParameters") or {}

    try:
        if raw_path.endswith("/api/overview"):
            return handle_overview()
        if "/api/buildings/" in raw_path and raw_path.endswith("/telemetry"):
            building_id = path_params.get("id")
            if not building_id:
                parts = raw_path.strip("/").split("/")
                building_id = parts[-2] if len(parts) >= 3 else ""
            return handle_building_telemetry(building_id)
        if raw_path.endswith("/api/query-metrics"):
            return handle_query_metrics()
        return _response(404, {"error": f"Route not found: {raw_path}"})
    except Exception as exc:
        return _response(500, {"error": str(exc)})
