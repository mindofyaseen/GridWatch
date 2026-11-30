import json
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.join(ROOT, "backend"))

import app


class FakeDynamoTable:
    def __init__(self, initial=None, key_field="rule_id"):
        self.items = {item[key_field]: dict(item) for item in (initial or [])}
        self.key_field = key_field

    def scan(self, Limit=50):
        return {"Items": list(self.items.values())[:Limit]}

    def get_item(self, Key):
        k = Key[self.key_field]
        return {"Item": self.items[k]} if k in self.items else {}

    def put_item(self, Item):
        self.items[Item[self.key_field]] = dict(Item)

    def update_item(self, Key, UpdateExpression, ExpressionAttributeValues, ReturnValues="ALL_NEW", ExpressionAttributeNames=None):
        k = Key[self.key_field]
        item = self.items[k]
        if ":e" in ExpressionAttributeValues:
            item["enabled"] = ExpressionAttributeValues[":e"]
        if ":t" in ExpressionAttributeValues:
            item["threshold"] = ExpressionAttributeValues[":t"]
        if ":s" in ExpressionAttributeValues:
            item["severity"] = ExpressionAttributeValues[":s"]
        if ":st" in ExpressionAttributeValues:
            item["status"] = ExpressionAttributeValues[":st"]
        if ":a" in ExpressionAttributeValues:
            item["assignee"] = ExpressionAttributeValues[":a"]
        if ":n" in ExpressionAttributeValues:
            item["notes"] = ExpressionAttributeValues[":n"]
        item["updated_at"] = ExpressionAttributeValues[":u"]
        return {"Attributes": dict(item)}

    def delete_item(self, Key):
        self.items.pop(Key[self.key_field], None)


class FakeDynamoResource:
    def __init__(self, tables):
        self.tables = tables

    def Table(self, name):
        return self.tables[name]


def test_list_rules_seeds_defaults_when_empty(monkeypatch):
    rules_tbl = FakeDynamoTable(key_field="rule_id")
    monkeypatch.setattr(app, "RULES_TABLE_NAME", "rules-tbl")
    monkeypatch.setattr(app, "dynamodb", FakeDynamoResource({"rules-tbl": rules_tbl}))
    resp = app.handle_list_rules()
    assert resp["statusCode"] == 200
    body = json.loads(resp["body"])
    assert len(body["rules"]) == 4


def test_create_rule_validation_rejects_bad_metric():
    resp = app.handle_create_rule({"metric": "invalid_metric", "operator": "gt", "threshold": 10, "description": "x"})
    assert resp["statusCode"] == 400


def test_create_rule_validation_rejects_bad_building():
    resp = app.handle_create_rule({"building_id": "BAD;SQL", "metric": "hvac_kw", "operator": "gt", "threshold": 10, "description": "x"})
    assert resp["statusCode"] == 400


def test_create_update_delete_rule_lifecycle(monkeypatch):
    rules_tbl = FakeDynamoTable(key_field="rule_id")
    monkeypatch.setattr(app, "RULES_TABLE_NAME", "rules-tbl")
    monkeypatch.setattr(app, "dynamodb", FakeDynamoResource({"rules-tbl": rules_tbl}))

    create_resp = app.handle_create_rule({
        "building_id": "BLDG-01",
        "metric": "hvac_kw",
        "operator": "gt",
        "threshold": 95,
        "severity": "critical",
        "description": "Test HVAC rule",
    })
    assert create_resp["statusCode"] == 201
    rule_id = json.loads(create_resp["body"])["rule"]["rule_id"]

    upd_resp = app.handle_update_rule(rule_id, {"enabled": False, "threshold": 110})
    assert upd_resp["statusCode"] == 200
    updated = json.loads(upd_resp["body"])["rule"]
    assert updated["enabled"] is False
    assert updated["threshold"] == 110

    del_resp = app.handle_delete_rule(rule_id)
    assert del_resp["statusCode"] == 200
    assert rule_id not in rules_tbl.items


def test_update_missing_rule_returns_404(monkeypatch):
    rules_tbl = FakeDynamoTable(key_field="rule_id")
    monkeypatch.setattr(app, "RULES_TABLE_NAME", "rules-tbl")
    monkeypatch.setattr(app, "dynamodb", FakeDynamoResource({"rules-tbl": rules_tbl}))
    resp = app.handle_update_rule("rule-missing", {"enabled": False})
    assert resp["statusCode"] == 404


def test_create_workorder_rejects_missing_title():
    resp = app.handle_create_workorder({"building_id": "BLDG-01", "title": ""})
    assert resp["statusCode"] == 400


def test_create_list_patch_delete_workorder_lifecycle(monkeypatch):
    wo_tbl = FakeDynamoTable(key_field="order_id")
    monkeypatch.setattr(app, "WORK_ORDERS_TABLE_NAME", "wo-tbl")
    monkeypatch.setattr(app, "dynamodb", FakeDynamoResource({"wo-tbl": wo_tbl}))

    create_resp = app.handle_create_workorder({
        "building_id": "BLDG-02",
        "title": "Fix AHU damper override",
        "category": "HVAC",
        "severity": "critical",
        "assignee": "Ops Team",
        "estimated_monthly_savings_usd": 1450,
    })
    assert create_resp["statusCode"] == 201
    order_id = json.loads(create_resp["body"])["workorder"]["order_id"]

    list_resp = app.handle_list_workorders()
    assert len(json.loads(list_resp["body"])["workorders"]) == 1

    patch_resp = app.handle_update_workorder(order_id, {"status": "In Progress", "notes": "Technician dispatched"})
    assert patch_resp["statusCode"] == 200
    assert json.loads(patch_resp["body"])["workorder"]["status"] == "In Progress"

    del_resp = app.handle_delete_workorder(order_id)
    assert del_resp["statusCode"] == 200
    assert order_id not in wo_tbl.items


def test_update_workorder_rejects_invalid_status(monkeypatch):
    wo_tbl = FakeDynamoTable(initial=[{"order_id": "WO-1234", "status": "Open"}], key_field="order_id")
    monkeypatch.setattr(app, "WORK_ORDERS_TABLE_NAME", "wo-tbl")
    monkeypatch.setattr(app, "dynamodb", FakeDynamoResource({"wo-tbl": wo_tbl}))
    resp = app.handle_update_workorder("WO-1234", {"status": "BogusStatus"})
    assert resp["statusCode"] == 400


def test_lambda_handler_routes_rules_and_workorders(monkeypatch):
    rules_tbl = FakeDynamoTable(key_field="rule_id")
    wo_tbl = FakeDynamoTable(key_field="order_id")
    monkeypatch.setattr(app, "RULES_TABLE_NAME", "rules-tbl")
    monkeypatch.setattr(app, "WORK_ORDERS_TABLE_NAME", "wo-tbl")
    monkeypatch.setattr(app, "dynamodb", FakeDynamoResource({"rules-tbl": rules_tbl, "wo-tbl": wo_tbl}))

    r1 = app.lambda_handler({"rawPath": "/api/rules", "requestContext": {"http": {"method": "GET"}}}, None)
    assert r1["statusCode"] == 200
    r2 = app.lambda_handler({"rawPath": "/api/workorders", "requestContext": {"http": {"method": "GET"}}}, None)
    assert r2["statusCode"] == 200


def test_decimal_to_native_converts_nested_values():
    from decimal import Decimal
    res = app._decimal_to_native({"a": Decimal("10"), "b": [Decimal("2.5")]})
    assert res == {"a": 10, "b": [2.5]}
