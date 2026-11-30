import React, { useEffect, useState } from "react";
import { Activity, Bell, Plus, Send, Trash2 } from "lucide-react";
import {
  createRule,
  deleteRule,
  fetchRules,
  ingestTelemetry,
  updateRule,
} from "../api";
import { AlertRule, BuildingSummary, IngestResponse } from "../types";

interface RulesAndIngestPanelProps {
  buildings: BuildingSummary[];
}

export const RulesAndIngestPanel: React.FC<RulesAndIngestPanelProps> = ({ buildings }) => {
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newMetric, setNewMetric] = useState("hvac_kw");
  const [newOperator, setNewOperator] = useState("gt");
  const [newThreshold, setNewThreshold] = useState("90");
  const [newSeverity, setNewSeverity] = useState<"info" | "warning" | "critical">("warning");
  const [newDescription, setNewDescription] = useState("");

  const [ingestBuilding, setIngestBuilding] = useState("BLDG-01");
  const [hvacKw, setHvacKw] = useState(96);
  const [solarKw, setSolarKw] = useState(38);
  const [gridKw, setGridKw] = useState(215);
  const [tariff, setTariff] = useState(0.29);
  const [ingesting, setIngesting] = useState(false);
  const [ingestResult, setIngestResult] = useState<IngestResponse | null>(null);

  const loadRules = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchRules();
      setRules(res.rules);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load rules");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRules();
  }, []);

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDescription.trim()) return;
    try {
      const res = await createRule({
        building_id: "ALL",
        metric: newMetric,
        operator: newOperator,
        threshold: Number(newThreshold),
        severity: newSeverity,
        enabled: true,
        description: newDescription.trim(),
      });
      setRules((prev) => [...prev, res.rule]);
      setNewDescription("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create rule");
    }
  };

  const handleToggleRule = async (rule: AlertRule) => {
    try {
      const res = await updateRule(rule.rule_id, { enabled: !rule.enabled });
      setRules((prev) => prev.map((r) => (r.rule_id === rule.rule_id ? res.rule : r)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update rule");
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    try {
      await deleteRule(ruleId);
      setRules((prev) => prev.filter((r) => r.rule_id !== ruleId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete rule");
    }
  };

  const handleIngest = async () => {
    setIngesting(true);
    setError(null);
    try {
      const res = await ingestTelemetry({
        building_id: ingestBuilding,
        grid_kw: gridKw,
        solar_kw: solarKw,
        hvac_kw: hvacKw,
        lighting_kw: 34,
        tariff_usd_per_kwh: tariff,
      });
      setIngestResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to ingest telemetry");
    } finally {
      setIngesting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Persistent DynamoDB Alert Rules Engine */}
      <div className="solar-card rounded-2xl p-6 lg:col-span-7">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#059669]">
              <Bell className="h-4 w-4 text-[#f59e0b]" />
              <span>DynamoDB Alert Rules Engine</span>
            </div>
            <h3 className="mt-1 text-lg font-semibold text-[#0f2419]">
              Persistent Facility Threshold Rules
            </h3>
          </div>
          <span className="rounded-full bg-[#ecfdf5] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#059669]">
            {rules.filter((r) => r.enabled).length} active
          </span>
        </div>

        {error && (
          <div className="mt-3 rounded-xl border border-[#dc2626]/30 bg-[#fef2f2] p-3 text-xs text-[#991b1b]">
            {error}
          </div>
        )}

        <form onSubmit={handleCreateRule} className="mt-4 grid grid-cols-1 gap-2 rounded-xl border border-[#0f2419]/10 bg-[#f7f6f2] p-3 sm:grid-cols-6">
          <select
            value={newMetric}
            onChange={(e) => setNewMetric(e.target.value)}
            className="h-8 rounded-lg border border-[#0f2419]/15 bg-white px-2 text-xs text-[#0f2419]"
          >
            <option value="hvac_kw">hvac_kw</option>
            <option value="grid_kw">grid_kw</option>
            <option value="solar_offset_pct">solar_offset_pct</option>
            <option value="tariff_usd_per_kwh">tariff_usd_per_kwh</option>
            <option value="waste_kw">waste_kw</option>
          </select>
          <select
            value={newOperator}
            onChange={(e) => setNewOperator(e.target.value)}
            className="h-8 rounded-lg border border-[#0f2419]/15 bg-white px-2 text-xs text-[#0f2419]"
          >
            <option value="gt">&gt;</option>
            <option value="gte">&gt;=</option>
            <option value="lt">&lt;</option>
            <option value="lte">&lt;=</option>
          </select>
          <input
            type="number"
            step="0.01"
            value={newThreshold}
            onChange={(e) => setNewThreshold(e.target.value)}
            className="h-8 rounded-lg border border-[#0f2419]/15 bg-white px-2 font-mono text-xs text-[#0f2419]"
            placeholder="Threshold"
          />
          <select
            value={newSeverity}
            onChange={(e) => setNewSeverity(e.target.value as "info" | "warning" | "critical")}
            className="h-8 rounded-lg border border-[#0f2419]/15 bg-white px-2 text-xs text-[#0f2419]"
          >
            <option value="warning">warning</option>
            <option value="critical">critical</option>
            <option value="info">info</option>
          </select>
          <input
            type="text"
            value={newDescription}
            onChange={(e) => setNewDescription(e.target.value)}
            placeholder="Rule description"
            className="h-8 rounded-lg border border-[#0f2419]/15 bg-white px-2 text-xs text-[#0f2419] sm:col-span-2"
          />
          <button
            type="submit"
            className="flex h-8 cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#0f2419] px-3 text-xs font-medium text-white hover:bg-[#1a3a29] sm:col-span-6"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Persistent Rule to DynamoDB
          </button>
        </form>

        <div className="mt-4 space-y-2">
          {loading ? (
            <div className="h-24 animate-pulse rounded-xl bg-[#efece5]" />
          ) : (
            rules.map((rule) => (
              <div
                key={rule.rule_id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#0f2419]/10 bg-[#f7f6f2] px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-[#0f2419]">
                      {rule.metric} {rule.operator} {rule.threshold}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        rule.severity === "critical"
                          ? "bg-[#fef2f2] text-[#dc2626]"
                          : "bg-[#fffbeb] text-[#d97706]"
                      }`}
                    >
                      {rule.severity}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[#526058]">{rule.description}</div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => void handleToggleRule(rule)}
                    className={`h-7 cursor-pointer rounded-lg px-2.5 text-[11px] font-semibold ${
                      rule.enabled
                        ? "bg-[#ecfdf5] text-[#059669]"
                        : "bg-white text-[#737d78] border border-[#0f2419]/15"
                    }`}
                  >
                    {rule.enabled ? "Enabled" : "Paused"}
                  </button>
                  <button
                    onClick={() => void handleDeleteRule(rule.rule_id)}
                    className="cursor-pointer rounded-lg p-1.5 text-[#737d78] hover:bg-[#fef2f2] hover:text-[#dc2626]"
                    aria-label={`Delete ${rule.rule_id}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Right: Live Smart-Meter Telemetry Ingest Tester */}
      <div className="solar-card rounded-2xl p-6 lg:col-span-5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#059669]">
          <Activity className="h-4 w-4 text-[#f59e0b]" />
          <span>Live Telemetry Ingest (`POST /api/ingest`)</span>
        </div>
        <h3 className="mt-1 text-lg font-semibold text-[#0f2419]">
          Send Live Smart-Meter Reading to AWS
        </h3>
        <p className="mt-1 text-xs text-[#526058]">
          Evaluates incoming power telemetry against DynamoDB rules and persists raw JSON to S3 landing for nightly Parquet compaction.
        </p>

        <div className="mt-4 space-y-3 rounded-xl border border-[#0f2419]/10 bg-[#f7f6f2] p-4 text-xs">
          <div>
            <label className="font-medium text-[#0f2419]">Target Building</label>
            <select
              value={ingestBuilding}
              onChange={(e) => setIngestBuilding(e.target.value)}
              className="mt-1 h-8 w-full rounded-lg border border-[#0f2419]/15 bg-white px-2.5 text-[#0f2419]"
            >
              {(buildings.length ? buildings : [{ building_id: "BLDG-01", building_name: "North Science Lab" }]).map((b) => (
                <option key={b.building_id} value={b.building_id}>
                  {b.building_name} ({b.building_id})
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex justify-between">
              <span className="font-medium text-[#0f2419]">HVAC Load (kW)</span>
              <span className="font-mono font-semibold text-[#dc2626]">{hvacKw} kW</span>
            </div>
            <input
              type="range"
              min={20}
              max={150}
              value={hvacKw}
              onChange={(e) => setHvacKw(Number(e.target.value))}
              className="mt-1 w-full cursor-pointer accent-[#0f2419]"
            />
          </div>

          <div>
            <div className="flex justify-between">
              <span className="font-medium text-[#0f2419]">Rooftop Solar (kW)</span>
              <span className="font-mono font-semibold text-[#059669]">{solarKw} kW</span>
            </div>
            <input
              type="range"
              min={0}
              max={160}
              value={solarKw}
              onChange={(e) => setSolarKw(Number(e.target.value))}
              className="mt-1 w-full cursor-pointer accent-[#059669]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-medium text-[#0f2419]">Grid Import (kW)</label>
              <input
                type="number"
                value={gridKw}
                onChange={(e) => setGridKw(Number(e.target.value))}
                className="mt-1 h-8 w-full rounded-lg border border-[#0f2419]/15 bg-white px-2 font-mono text-[#0f2419]"
              />
            </div>
            <div>
              <label className="font-medium text-[#0f2419]">Tariff ($/kWh)</label>
              <input
                type="number"
                step="0.01"
                value={tariff}
                onChange={(e) => setTariff(Number(e.target.value))}
                className="mt-1 h-8 w-full rounded-lg border border-[#0f2419]/15 bg-white px-2 font-mono text-[#0f2419]"
              />
            </div>
          </div>

          <button
            onClick={() => void handleIngest()}
            disabled={ingesting}
            className="flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#0f2419] text-xs font-semibold text-white hover:bg-[#1a3a29] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {ingesting ? "Ingesting to AWS..." : "Ingest Live Event"}
          </button>
        </div>

        {ingestResult && (
          <div className="mt-4 space-y-2 rounded-xl border border-[#059669]/30 bg-[#ecfdf5] p-3.5 text-xs">
            <div className="flex items-center justify-between font-mono font-semibold text-[#059669]">
              <span>ID: {ingestResult.ingestion_id}</span>
              <span className="uppercase">{ingestResult.waste_classification}</span>
            </div>
            <div className="font-mono text-[11px] text-[#526058]">
              S3 Key: {ingestResult.s3_key}
            </div>
            <div className="font-semibold text-[#0f2419]">
              Triggered Rules ({ingestResult.triggered_alerts.length}):
            </div>
            {ingestResult.triggered_alerts.length === 0 ? (
              <div className="text-[#526058]">No alert thresholds breached.</div>
            ) : (
              <ul className="space-y-1">
                {ingestResult.triggered_alerts.map((a) => (
                  <li key={a.rule_id} className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] text-[#991b1b]">
                    <span className="font-mono font-semibold">{a.metric}</span> = {a.observed} (rule {a.operator} {a.threshold})
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
