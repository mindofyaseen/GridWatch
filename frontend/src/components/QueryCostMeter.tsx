import React from "react";
import { Activity, Cloud, Database, Leaf, Zap } from "lucide-react";
import { QueryMetrics } from "../types";

interface QueryCostMeterProps {
  metrics: QueryMetrics | null;
  loading: boolean;
  onRunColdQuery: () => void;
}

const V1_BASELINE_MB = 730.1;
const V1_BASELINE_WALL_MS = 5669;

export const QueryCostMeter: React.FC<QueryCostMeterProps> = ({
  metrics,
  loading,
  onRunColdQuery,
}) => {
  const cacheStatus = metrics?.CacheStatus || "COLD PARQUET";
  const isWarm = cacheStatus === "WARM CACHE";
  const scannedMb = metrics ? metrics.DataScannedMB : 0;
  const scanReductionPct = Math.max(
    0,
    Math.min(100, ((V1_BASELINE_MB - scannedMb) / V1_BASELINE_MB) * 100)
  );

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cloud className="h-4 w-4 text-cyan-400" />
          <h3 className="text-sm font-semibold text-slate-100">
            Cloud Query Cost & Carbon Meter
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

        <div className="flex items-center gap-2">
          <span className="hidden rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300 sm:inline-block">
            {scanReductionPct.toFixed(1)}% scan reduction vs v1 ({V1_BASELINE_MB} MB / {V1_BASELINE_WALL_MS.toLocaleString()} ms)
          </span>
          <button
            onClick={onRunColdQuery}
            disabled={loading}
            className="flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 font-mono text-[11px] text-amber-200 transition hover:bg-amber-500/20 disabled:opacity-50"
          >
            <Zap className="h-3 w-3" />
            Run Cold Parquet (?nocache=true)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Database className="h-3.5 w-3.5 text-cyan-400" />
            Data Scanned
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-slate-100">
            {metrics ? `${metrics.DataScannedMB.toFixed(2)} MB` : "0.00 MB"}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Activity className="h-3.5 w-3.5 text-amber-400" />
            Engine Latency
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-slate-100">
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
          <div className="text-[11px] text-slate-400">Estimated Query Cost</div>
          <div className="mt-1 font-mono text-lg font-bold text-emerald-400">
            {metrics ? `$${metrics.EstimatedQueryCostUSD.toFixed(6)}` : "$0.000000"}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Leaf className="h-3.5 w-3.5 text-emerald-400" />
            Estimated Carbon
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-slate-100">
            {metrics ? `${metrics.EstimatedCO2Grams.toFixed(4)} g CO2` : "0.0000 g CO2"}
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-xs text-emerald-200/90">
        <span>
          Well-Architected v2: Partitioned Snappy Parquet with Glue Partition Projection, DynamoDB TTL Cache and Graviton ARM64 Lambda.
        </span>
        {metrics?.Endpoint && (
          <span className="font-mono text-[11px] text-slate-400">
            Last Endpoint: {metrics.Endpoint}
          </span>
        )}
      </div>
    </div>
  );
};
