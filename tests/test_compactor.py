import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.join(ROOT, "backend"))

import compactor


def test_compactor_skips_without_bucket(monkeypatch):
    monkeypatch.setattr(compactor, "TELEMETRY_BUCKET", "")
    res = compactor.lambda_handler({}, None)
    assert res["status"] == "skipped"


def test_compactor_handles_empty_landing(monkeypatch):
    monkeypatch.setattr(compactor, "TELEMETRY_BUCKET", "test-bucket")

    class FakeS3:
        def list_objects_v2(self, Bucket, Prefix, MaxKeys):
            return {"Contents": []}

    monkeypatch.setattr(compactor, "s3", FakeS3())
    res = compactor.lambda_handler({}, None)
    assert res["status"] == "no_new_landing_files"


def test_compactor_starts_athena_insert_when_files_exist(monkeypatch):
    monkeypatch.setattr(compactor, "TELEMETRY_BUCKET", "test-bucket")

    class FakeS3:
        def list_objects_v2(self, Bucket, Prefix, MaxKeys):
            return {"Contents": [{"Key": "landing/2026-11-30/part.json", "Size": 1024}]}

    class FakeAthena:
        def start_query_execution(self, QueryString, QueryExecutionContext, WorkGroup):
            assert "INSERT INTO" in QueryString
            return {"QueryExecutionId": "compactor-qid-123"}

    monkeypatch.setattr(compactor, "s3", FakeS3())
    monkeypatch.setattr(compactor, "athena", FakeAthena())
    res = compactor.lambda_handler({}, None)
    assert res["status"] == "compaction_started"
    assert res["landing_files"] == 1
    assert res["query_execution_id"] == "compactor-qid-123"
