import argparse
import concurrent.futures
import io
from datetime import datetime, timedelta, timezone
import boto3
import pyarrow as pa
import pyarrow.parquet as pq

from generate_telemetry import BUILDINGS, generate_building_records

PARQUET_SCHEMA = pa.schema([
    ("building_name", pa.string()),
    ("building_type", pa.string()),
    ("region_zone", pa.string()),
    ("timestamp", pa.string()),
    ("hour_of_day", pa.int32()),
    ("consumed_kwh", pa.float64()),
    ("solar_generated_kwh", pa.float64()),
    ("grid_import_kwh", pa.float64()),
    ("hvac_kwh", pa.float64()),
    ("lighting_kwh", pa.float64()),
    ("chiller_kwh", pa.float64()),
    ("ev_charger_kwh", pa.float64()),
    ("waste_kwh", pa.float64()),
    ("tariff_usd_per_kwh", pa.float64()),
    ("cost_usd", pa.float64()),
    ("waste_cost_usd", pa.float64()),
    ("anomaly_type", pa.string()),
    ("anomaly_severity", pa.string()),
    ("outside_temp_c", pa.float64()),
    ("occupancy_pct", pa.float64()),
])


def upload_parquet_partition(s3_client, bucket, key, rows):
    columns = {field.name: [] for field in PARQUET_SCHEMA}
    for r in rows:
        for field in PARQUET_SCHEMA:
            columns[field.name].append(r[field.name])

    table = pa.table(columns, schema=PARQUET_SCHEMA)
    buf = io.BytesIO()
    pq.write_table(table, buf, compression="snappy")
    payload = buf.getvalue()
    s3_client.put_object(
        Bucket=bucket,
        Key=key,
        Body=payload,
        ContentType="application/octet-stream",
    )
    return len(payload)


def main():
    parser = argparse.ArgumentParser(description="Generate pruned Snappy Parquet partitions in S3")
    parser.add_argument("--bucket", required=True, help="Target S3 bucket name")
    parser.add_argument("--days", type=int, default=90, help="Number of days of telemetry")
    parser.add_argument("--prefix", default="parquet", help="S3 key prefix")
    args = parser.parse_args()

    import json

    s3 = boto3.client("s3")
    end_dt = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    start_dt = end_dt - timedelta(days=args.days)

    print(f"Generating pruned Snappy Parquet partitions for {len(BUILDINGS)} buildings ({args.days} days)...")
    tasks = []

    with concurrent.futures.ThreadPoolExecutor(max_workers=16) as executor:
        for bldg in BUILDINGS:
            json_lines = generate_building_records(bldg, start_dt, days=args.days)
            by_date = {}
            for line in json_lines:
                rec = json.loads(line)
                # F-03: Prune redundant metadata fields not declared in Glue schema
                pruned = {field.name: rec[field.name] for field in PARQUET_SCHEMA}
                by_date.setdefault(rec["date_str"], []).append(pruned)

            for date_str, day_rows in by_date.items():
                key = f"{args.prefix}/building_id={bldg['id']}/date_str={date_str}/data.parquet"
                tasks.append(executor.submit(upload_parquet_partition, s3, args.bucket, key, day_rows))

        total_bytes = 0
        completed = 0
        for fut in concurrent.futures.as_completed(tasks):
            total_bytes += fut.result()
            completed += 1
            if completed % 180 == 0 or completed == len(tasks):
                print(f"Uploaded {completed}/{len(tasks)} Parquet partitions ({total_bytes / (1024 * 1024):.2f} MB)...")

    print(f"Parquet upload complete. Total Snappy Parquet size in S3: {total_bytes / (1024 * 1024):.2f} MB")


if __name__ == "__main__":
    main()
