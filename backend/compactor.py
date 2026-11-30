import os
from datetime import datetime, timedelta, timezone
import boto3

s3 = boto3.client("s3")
athena = boto3.client("athena")

TELEMETRY_BUCKET = os.environ.get("TELEMETRY_BUCKET", "")
GLUE_DATABASE = os.environ.get("GLUE_DATABASE", "gridwatch_db")
LEGACY_JSON_TABLE = os.environ.get("LEGACY_JSON_TABLE", "smart_meter_telemetry_legacy_json")
PARQUET_TABLE = os.environ.get("PARQUET_TABLE", "smart_meter_telemetry_parquet")
ATHENA_WORKGROUP = os.environ.get("ATHENA_WORKGROUP", "gridwatch-workgroup")


def lambda_handler(event, context):
    """Daily EventBridge compaction check for landing JSON telemetry."""
    if not TELEMETRY_BUCKET:
        return {"status": "skipped", "reason": "TELEMETRY_BUCKET not configured"}

    landing_resp = s3.list_objects_v2(
        Bucket=TELEMETRY_BUCKET,
        Prefix="landing/",
        MaxKeys=100,
    )
    landing_keys = [obj["Key"] for obj in landing_resp.get("Contents", []) if obj["Size"] > 0]

    if not landing_keys:
        return {
            "status": "no_new_landing_files",
            "checked_at": datetime.now(timezone.utc).isoformat(),
            "parquet_table": PARQUET_TABLE,
        }

    target_date = (datetime.now(timezone.utc).date() - timedelta(days=1)).strftime("%Y-%m-%d")
    sql = f"""
    INSERT INTO {GLUE_DATABASE}.{PARQUET_TABLE}
    SELECT
        building_name,
        building_type,
        region_zone,
        timestamp,
        hour_of_day,
        consumed_kwh,
        solar_generated_kwh,
        grid_import_kwh,
        hvac_kwh,
        lighting_kwh,
        chiller_kwh,
        ev_charger_kwh,
        waste_kwh,
        tariff_usd_per_kwh,
        cost_usd,
        waste_cost_usd,
        anomaly_type,
        anomaly_severity,
        outside_temp_c,
        occupancy_pct,
        building_id,
        date_str
    FROM {GLUE_DATABASE}.{LEGACY_JSON_TABLE}
    WHERE date_str = '{target_date}'
    """
    resp = athena.start_query_execution(
        QueryString=sql,
        QueryExecutionContext={"Database": GLUE_DATABASE},
        WorkGroup=ATHENA_WORKGROUP,
    )
    return {
        "status": "compaction_started",
        "landing_files": len(landing_keys),
        "query_execution_id": resp["QueryExecutionId"],
        "target_date": target_date,
    }
