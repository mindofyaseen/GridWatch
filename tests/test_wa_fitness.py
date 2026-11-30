import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.join(ROOT, "scripts"))

from wa_fitness_check import check_backend, check_template, run_fitness_gate


def test_live_repo_passes_fitness_gate():
    errors = run_fitness_gate(ROOT)
    assert errors == [], f"Expected zero fitness errors, got: {errors}"


def test_detects_x86_regression():
    with open(os.path.join(ROOT, "infra", "template.yaml"), "r", encoding="utf-8") as f:
        broken = f.read().replace("arm64", "x86_64")
    errors = check_template(broken)
    assert any("SUS03-BP04" in e for e in errors)


def test_detects_missing_throttling():
    with open(os.path.join(ROOT, "infra", "template.yaml"), "r", encoding="utf-8") as f:
        broken = f.read().replace("ThrottlingRateLimit:", "DisabledRateLimit:")
    errors = check_template(broken)
    assert any("COST08-BP02" in e for e in errors)


def test_detects_missing_s3_lifecycle():
    with open(os.path.join(ROOT, "infra", "template.yaml"), "r", encoding="utf-8") as f:
        broken = f.read().replace("GLACIER_IR", "STANDARD")
    errors = check_template(broken)
    assert any("COST03-BP03" in e for e in errors)


def test_detects_unpartitioned_primary_json():
    with open(os.path.join(ROOT, "infra", "template.yaml"), "r", encoding="utf-8") as f:
        broken = f.read().replace("ParquetHiveSerDe", "JsonSerDe")
    errors = check_template(broken)
    assert any("SUS04-BP02" in e for e in errors)


def test_detects_missing_cache_in_backend():
    errors = check_backend("def handler(event, ctx): return {}")
    assert any("PERF03-BP05" in e for e in errors)


def test_detects_missing_prewarmer_in_backend():
    errors = check_backend("CACHE_TABLE_NAME = 'x'; import boto3; dynamodb = boto3.client('dynamodb')")
    assert any("SUS03-BP02" in e for e in errors)


def test_detects_missing_nightly_compactor():
    with open(os.path.join(ROOT, "infra", "template.yaml"), "r", encoding="utf-8") as f:
        broken = f.read().replace("NightlyCompactionSchedule:", "DisabledCompactionSchedule:")
    errors = check_template(broken)
    assert any("COST10-BP01" in e for e in errors)


def test_detects_missing_prewarmer_schedule():
    with open(os.path.join(ROOT, "infra", "template.yaml"), "r", encoding="utf-8") as f:
        broken = f.read().replace("PreWarmerSchedule:", "DisabledSchedule:")
    errors = check_template(broken)
    assert any("SUS03-BP02" in e for e in errors)


def test_detects_missing_security_headers_policy():
    with open(os.path.join(ROOT, "infra", "template.yaml"), "r", encoding="utf-8") as f:
        broken = f.read().replace("FrontendResponseHeadersPolicy:", "DisabledHeadersPolicy:")
    errors = check_template(broken)
    assert any("SEC08/SEC09" in e for e in errors)


def test_detects_missing_tls_secure_transport():
    with open(os.path.join(ROOT, "infra", "template.yaml"), "r", encoding="utf-8") as f:
        broken = f.read().replace("aws:SecureTransport", "aws:InsecureTransport")
    errors = check_template(broken)
    assert any("SEC08/SEC09" in e for e in errors)


def test_detects_missing_xray_tracing():
    with open(os.path.join(ROOT, "infra", "template.yaml"), "r", encoding="utf-8") as f:
        broken = f.read().replace("Tracing: Active", "Tracing: PassThrough")
    errors = check_template(broken)
    assert any("OPS04/PERF05" in e for e in errors)


def test_detects_missing_ops_dashboard():
    with open(os.path.join(ROOT, "infra", "template.yaml"), "r", encoding="utf-8") as f:
        broken = f.read().replace("GridWatchOpsDashboard:", "DisabledDashboard:")
    errors = check_template(broken)
    assert any("OPS04 FAIL" in e for e in errors)
