import React, { useState } from "react";
import { Activity, Award, Cloud, Database, Leaf, Zap } from "lucide-react";
import { BuildingSummary, QueryMetrics } from "../types";

interface QueryCostMeterProps {
  metrics: QueryMetrics | null;
  loading: boolean;
  buildings: BuildingSummary[];
  onRunQuery: (targetBuildingId: string | null, nocache: boolean) => void;
}

export const QueryCostMeter: React.FC<QueryCostMeterProps> = ({
  metrics,
  loading,
  buildings,
  onRunQuery,
}) => {
  const [targetId, setTargetId] = useState<string>("BLDG-01");
  const cacheStatus = metrics?.CacheStatus || "COLD PARQUET";
  const isWarm = cacheStatus === "WARM CACHE";

  return (
    <div className="space-y-4 rounded-xl border border-slate-800 bg-[#0d1421] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Cloud className="h-4 w-4 text-cyan-400" />
          <h3 className="text-sm font-semibold text-white">
            Live AWS Well-Architected Efficiency Panel
          </h3>
          <span
            className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
              isWarm
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-cyan-500/40 bg-cyan-500/15 text-cyan-300"
            }`}
          >
            {cacheStatus}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
          >
            <option value="ALL">All 12 Buildings (Overview)</option>
            {buildings.map((b) => (
              <option key={b.building_id} value={b.building_id}>
                {b.building_id} ({b.building_name})
              </option>
            ))}
          </select>

          <button
            onClick={() => onRunQuery(targetId === "ALL" ? null : targetId, true)}
            disabled={loading}
            className="flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 font-mono text-[11px] font-medium text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
          >
            <Zap className="h-3.5 w-3.5" />
            Trigger Cold Parquet (?nocache=true)
          </button>

          <button
            onClick={() => onRunQuery(targetId === "ALL" ? null : targetId, false)}
            disabled={loading}
            className="flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 font-mono text-[11px] font-medium text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
          >
            <Database className="h-3.5 w-3.5" />
            Trigger Warm Cache
          </button>
        </div>
      </div>

      {/* Live API Telemetry Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Database className="h-3.5 w-3.5 text-cyan-400" />
            Data Scanned
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-white">
            {metrics ? `${metrics.DataScannedMB.toFixed(2)} MB` : "0.00 MB"}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Activity className="h-3.5 w-3.5 text-amber-400" />
            Engine Latency
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-white">
            {metrics ? `${metrics.EngineExecutionTimeInMillis.toLocaleString()} ms` : "0 ms"}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
          <div className="text-[11px] text-slate-400">Cache Status</div>
          <div
            className={`mt-1 font-mono text-sm font-bold ${
              isWarm ? "text-emerald-400" : "text-cyan-300"
            }`}
          >
            {loading ? "QUERYING..." : cacheStatus}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
          <div className="text-[11px] text-slate-400">Estimated Cost</div>
          <div className="mt-1 font-mono text-lg font-bold text-emerald-400">
            {metrics ? `$${metrics.EstimatedQueryCostUSD.toFixed(6)}` : "$0.000000"}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Leaf className="h-3.5 w-3.5 text-emerald-400" />
            Estimated Carbon
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-white">
            {metrics ? `${metrics.EstimatedCO2Grams.toFixed(4)} g CO2` : "0.0000 g CO2"}
          </div>
        </div>
      </div>

      {/* Verified Before vs After Benchmark & WAR Summary */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs">
          <div className="font-semibold text-slate-200">Athena Scan & Latency Benchmark</div>
          <div className="mt-1.5 space-y-1 font-mono text-[11px]">
            <div className="text-rose-300">v1 Raw JSON: 730.10 MB / 5.67s wall</div>
            <div className="text-cyan-300">v2 Cold Parquet: 1.25 MB (-99.83%)</div>
            <div className="text-emerald-400">v2 Warm Cache: 0.00 MB / 825 ms wall</div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs">
          <div className="font-semibold text-slate-200">S3 Storage & Compute Efficiency</div>
          <div className="mt-1.5 space-y-1 font-mono text-[11px]">
            <div className="text-slate-300">S3 Footprint: 243.37 MB to 26.81 MB (-88.98%)</div>
            <div className="text-slate-300">Lambda Compute: AWS Graviton ARM64</div>
            <div className="text-slate-300">API Throttling: 20 req/s (burst 50)</div>
          </div>
        </div>

        <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
            <Award className="h-3.5 w-3.5" />
            AWS Well-Architected Score
          </div>
          <div className="mt-1.5 space-y-1 font-mono text-[11px] text-slate-200">
            <div>Maturity Score: 2.3/5 to 4.4/5</div>
            <div>High-Risk Findings: 5 High to 0 High</div>
            <div>Pillars: Sustainability, Cost, Performance</div>
          </div>
        </div>
      </div>
    </div>
  );
};
