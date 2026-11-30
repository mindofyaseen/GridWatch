import argparse
import concurrent.futures
import json
import math
import os
import random
from datetime import datetime, timedelta, timezone
import boto3

BUILDINGS = [
    {"id": "BLDG-01", "name": "Apex Financial Tower", "type": "Commercial Office", "zone": "North Grid", "base_kw": 420.0, "solar_kw": 140.0, "profile": "office", "health": "critical"},
    {"id": "BLDG-02", "name": "Meridian Data Center", "type": "Data Center", "zone": "North Grid", "base_kw": 780.0, "solar_kw": 210.0, "profile": "datacenter", "health": "drift"},
    {"id": "BLDG-03", "name": "SolarPark Logistics Hub", "type": "Logistics Warehouse", "zone": "West Microgrid", "base_kw": 260.0, "solar_kw": 320.0, "profile": "warehouse", "health": "optimal"},
    {"id": "BLDG-04", "name": "Horizon Medical Plaza", "type": "Healthcare Campus", "zone": "Central Grid", "base_kw": 540.0, "solar_kw": 160.0, "profile": "hospital", "health": "critical"},
    {"id": "BLDG-05", "name": "Vertex R&D Lab", "type": "Biotech Lab", "zone": "West Microgrid", "base_kw": 390.0, "solar_kw": 180.0, "profile": "lab", "health": "drift"},
    {"id": "BLDG-06", "name": "Harborview Retail Mall", "type": "Retail Complex", "zone": "South Grid", "base_kw": 460.0, "solar_kw": 200.0, "profile": "retail", "health": "critical"},
    {"id": "BLDG-07", "name": "Metro Cold Storage", "type": "Refrigerated Depot", "zone": "South Grid", "base_kw": 510.0, "solar_kw": 240.0, "profile": "cold_storage", "health": "drift"},
    {"id": "BLDG-08", "name": "Beacon Civic Center", "type": "Municipal Campus", "zone": "Central Grid", "base_kw": 220.0, "solar_kw": 175.0, "profile": "office", "health": "optimal"},
    {"id": "BLDG-09", "name": "Titan Manufacturing Plant", "type": "Light Industrial", "zone": "East Microgrid", "base_kw": 630.0, "solar_kw": 290.0, "profile": "industrial", "health": "critical"},
    {"id": "BLDG-10", "name": "Summit University Hall", "type": "Higher Education", "zone": "North Grid", "base_kw": 310.0, "solar_kw": 195.0, "profile": "office", "health": "optimal"},
    {"id": "BLDG-11", "name": "Oasis EV Superhub", "type": "EV Charging Depot", "zone": "East Microgrid", "base_kw": 480.0, "solar_kw": 340.0, "profile": "ev_hub", "health": "drift"},
    {"id": "BLDG-12", "name": "Pacific Tech Campus", "type": "Tech Campus", "zone": "West Microgrid", "base_kw": 360.0, "solar_kw": 280.0, "profile": "office", "health": "optimal"},
]


def get_tariff(hour):
    if 16 <= hour < 21:
        return 0.28
    if 9 <= hour < 16:
        return 0.17
    return 0.09


def generate_building_records(bldg, start_dt, days=90, seed=42):
    rng = random.Random(f"{seed}-{bldg['id']}")
    total_intervals = days * 24 * 12
    lines = []

    for i in range(total_intervals):
        ts = start_dt + timedelta(minutes=5 * i)
        hour = ts.hour
        minute = ts.minute
        weekday = ts.weekday()
        is_weekend = weekday >= 5
        date_str = ts.strftime("%Y-%m-%d")

        # Outside temperature diurnal curve
        temp_c = 22.0 + 7.5 * math.sin((hour - 9) * math.pi / 12.0) + rng.uniform(-1.2, 1.2)

        # Occupancy curve
        if bldg["profile"] in ("datacenter", "hospital", "cold_storage"):
            occupancy = 85.0 + rng.uniform(-5.0, 10.0)
        elif is_weekend:
            occupancy = 15.0 + rng.uniform(0.0, 10.0)
        elif 8 <= hour <= 18:
            occupancy = 78.0 + rng.uniform(-10.0, 18.0)
        else:
            occupancy = 8.0 + rng.uniform(0.0, 6.0)

        # Solar irradiance curve (6am to 6pm)
        if 6 <= hour <= 18:
            solar_factor = math.sin((hour + minute / 60.0 - 6.0) * math.pi / 12.0)
            cloud_factor = rng.uniform(0.72, 1.0)
            solar_kw = bldg["solar_kw"] * max(0.0, solar_factor) * cloud_factor
        else:
            solar_kw = 0.0

        # Base load factors
        occ_ratio = occupancy / 100.0
        hvac_kw = bldg["base_kw"] * (0.28 + 0.22 * occ_ratio + max(0.0, (temp_c - 20.0) * 0.02))
        lighting_kw = bldg["base_kw"] * (0.08 + 0.16 * occ_ratio)
        chiller_kw = bldg["base_kw"] * (0.14 + 0.12 * occ_ratio + max(0.0, (temp_c - 22.0) * 0.015))
        ev_kw = bldg["base_kw"] * (0.22 if bldg["profile"] == "ev_hub" else 0.06) * (0.4 + 0.6 * occ_ratio)

        anomaly_type = "none"
        anomaly_severity = "none"
        waste_kw = 0.0

        health = bldg["health"]
        anom_roll = rng.random()

        # Inject realistic industry anomalies
        if (hour >= 20 or hour < 5) and occupancy < 20.0:
            if (health == "critical" and anom_roll < 0.42) or (health == "drift" and anom_roll < 0.15):
                anomaly_type = "after_hours_hvac"
                anomaly_severity = "critical" if health == "critical" else "warning"
                extra_hvac = bldg["base_kw"] * rng.uniform(0.22, 0.38)
                hvac_kw += extra_hvac
                waste_kw = extra_hvac
        elif 11 <= hour <= 15 and solar_kw > 20.0:
            if (health == "critical" and anom_roll < 0.22) or (health == "drift" and anom_roll < 0.14):
                anomaly_type = "solar_inverter_curtailment"
                anomaly_severity = "warning"
                curtailed = solar_kw * rng.uniform(0.30, 0.55)
                solar_kw -= curtailed
                waste_kw = curtailed
        elif 12 <= hour <= 17 and temp_c > 25.0:
            if (health == "critical" and anom_roll < 0.25) or (health == "drift" and anom_roll < 0.18):
                anomaly_type = "chiller_efficiency_drift"
                anomaly_severity = "warning" if health == "drift" else "critical"
                extra_chiller = chiller_kw * rng.uniform(0.25, 0.45)
                chiller_kw += extra_chiller
                waste_kw = extra_chiller
        elif 16 <= hour <= 20:
            if (health == "critical" and anom_roll < 0.28) or (health == "drift" and anom_roll < 0.12):
                anomaly_type = "peak_tariff_spike"
                anomaly_severity = "critical"
                spike_ev = bldg["base_kw"] * rng.uniform(0.18, 0.30)
                ev_kw += spike_ev
                waste_kw = spike_ev
        elif (hour >= 21 or hour < 5) and anom_roll < 0.05:
            anomaly_type = "lighting_baseline_creep"
            anomaly_severity = "warning"
            extra_light = bldg["base_kw"] * rng.uniform(0.08, 0.14)
            lighting_kw += extra_light
            waste_kw = extra_light

        total_kw = hvac_kw + lighting_kw + chiller_kw + ev_kw
        interval_hours = 5.0 / 60.0

        consumed_kwh = round(total_kw * interval_hours, 3)
        solar_kwh = round(solar_kw * interval_hours, 3)
        grid_import_kwh = round(max(0.0, consumed_kwh - solar_kwh), 3)
        waste_kwh = round(waste_kw * interval_hours, 3)

        tariff = get_tariff(hour)
        cost_usd = round(grid_import_kwh * tariff, 4)
        waste_cost_usd = round(waste_kwh * tariff, 4)

        record = {
            "building_id": bldg["id"],
            "building_name": bldg["name"],
            "building_type": bldg["type"],
            "region_zone": bldg["zone"],
            "timestamp": ts.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "date_str": date_str,
            "hour_of_day": hour,
            "consumed_kwh": consumed_kwh,
            "solar_generated_kwh": solar_kwh,
            "grid_import_kwh": grid_import_kwh,
            "hvac_kwh": round(hvac_kw * interval_hours, 3),
            "lighting_kwh": round(lighting_kw * interval_hours, 3),
            "chiller_kwh": round(chiller_kw * interval_hours, 3),
            "ev_charger_kwh": round(ev_kw * interval_hours, 3),
            "waste_kwh": waste_kwh,
            "tariff_usd_per_kwh": tariff,
            "cost_usd": cost_usd,
            "waste_cost_usd": waste_cost_usd,
            "anomaly_type": anomaly_type,
            "anomaly_severity": anomaly_severity,
            "outside_temp_c": round(temp_c, 2),
            "occupancy_pct": round(occupancy, 1),
            "meter_id": f"MTR-{bldg['id']}-MAIN-01",
            "firmware_version": "gw-smartmeter-v4.2.1",
            "voltage_v": round(480.0 + rng.uniform(-3.5, 3.5), 2),
            "power_factor": round(rng.uniform(0.91, 0.99), 3),
            "frequency_hz": round(60.0 + rng.uniform(-0.04, 0.04), 3),
            "inverter_efficiency_pct": round(rng.uniform(95.2, 98.7), 2),
            "grid_carbon_gco2_kwh": round(380.0 + 45.0 * math.sin(hour * math.pi / 12.0), 1),
            "bms_telemetry_notes": "Raw unpartitioned smart-meter stream from building edge gateway",
        }
        lines.append(json.dumps(record, separators=(",", ":")))

    return lines


def upload_chunk(s3_client, bucket, key, payload_bytes):
    s3_client.put_object(
        Bucket=bucket,
        Key=key,
        Body=payload_bytes,
        ContentType="application/json",
    )
    return len(payload_bytes)


def main():
    parser = argparse.ArgumentParser(description="Generate and upload GridWatch raw JSON telemetry to S3")
    parser.add_argument("--bucket", required=True, help="Target S3 bucket name")
    parser.add_argument("--days", type=int, default=90, help="Number of days of telemetry")
    parser.add_argument("--prefix", default="telemetry", help="S3 key prefix")
    args = parser.parse_args()

    s3 = boto3.client("s3")
    end_dt = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    start_dt = end_dt - timedelta(days=args.days)

    print(f"Generating {args.days} days of 5-minute telemetry for {len(BUILDINGS)} buildings...")
    upload_tasks = []

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as executor:
        for bldg in BUILDINGS:
            lines = generate_building_records(bldg, start_dt, days=args.days)
            chunk_size = len(lines) // 4
            for part_idx in range(4):
                start_i = part_idx * chunk_size
                end_i = len(lines) if part_idx == 3 else (part_idx + 1) * chunk_size
                body = ("\n".join(lines[start_i:end_i]) + "\n").encode("utf-8")
                key = f"{args.prefix}/{bldg['id']}_part_{part_idx + 1}.json"
                upload_tasks.append((key, executor.submit(upload_chunk, s3, args.bucket, key, body)))

        total_bytes = 0
        for key, fut in upload_tasks:
            sz = fut.result()
            total_bytes += sz
            print(f"Uploaded s3://{args.bucket}/{key} ({sz / (1024 * 1024):.2f} MB)")

    print(f"Upload complete. Total raw JSON size in S3: {total_bytes / (1024 * 1024):.2f} MB")


if __name__ == "__main__":
    main()
