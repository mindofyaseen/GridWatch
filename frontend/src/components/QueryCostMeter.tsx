import React, { useState } from "react";
import { Award, Cloud, Database, Zap } from "lucide-react";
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
    <div className="glass-panel space-y-5 rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Cloud className="h-4 w-4 text-cyan-400" />
          <h3 className="text-base font-semibold text-white">
            Live AWS Well-Architected efficiency proof
          </h3>
          <span
            className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${
              isWarm
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-cyan-500/40 bg-cyan-500/15 text-cyan-300"
            }`}
          >
            {loading ? "Querying..." : cacheStatus}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            className="cursor-pointer rounded-xl border border-white/15 bg-[#090d16] px-3 py-1.5 text-xs text-slate-200 focus:border-emerald-500/60 focus:outline-none"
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
            className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
          >
            <Zap className="h-3.5 w-3.5" />
            Cold Parquet (?nocache=true)
          </button>

          <button
            onClick={() => onRunQuery(targetId === "ALL" ? null : targetId, false)}
            disabled={loading}
            className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <Database className="h-3.5 w-3.5" />
            Warm Cache
          </button>
        </div>
      </div>

      {/* Live API Telemetry Strip */}
      <div className="grid grid-cols-2 gap-4 border-y border-white/[0.08] py-4 sm:grid-cols-5">
        <div>
          <div className="text-xs text-slate-400">Data scanned</div>
          <div className="mt-1 font-mono text-xl font-bold text-white">
            {metrics ? `${metrics.DataScannedMB.toFixed(2)} MB` : "0.00 MB"}
          </div>
        </div>

        <div>
          <div className="text-xs text-slate-400">Engine latency</div>
          <div className="mt-1 font-mono text-xl font-bold text-white">
            {metrics ? `${metrics.EngineExecutionTimeInMillis.toLocaleString()} ms` : "0 ms"}
          </div>
        </div>

        <div>
          <div className="text-xs text-slate-400">Cache status</div>
          <div
            className={`mt-1 font-mono text-sm font-bold ${
              isWarm ? "text-emerald-400" : "text-cyan-300"
            }`}
          >
            {cacheStatus}
          </div>
        </div>

        <div>
          <div className="text-xs text-slate-400">Estimated cost</div>
          <div className="mt-1 font-mono text-xl font-bold text-emerald-400">
            {metrics ? `$${metrics.EstimatedQueryCostUSD.toFixed(6)}` : "$0.000000"}
          </div>
        </div>

        <div>
          <div className="text-xs text-slate-400">Query carbon</div>
          <div className="mt-1 font-mono text-xl font-bold text-white">
            {metrics ? `${metrics.EstimatedCO2Grams.toFixed(4)} g CO2` : "0.0000 g CO2"}
          </div>
        </div>
      </div>

      {/* Verified Benchmark & Well-Architected Proof */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-white/[0.07] bg-[#090d16]/60 p-3.5 text-xs">
          <div className="font-semibold text-white">Athena scan & latency proof</div>
          <div className="mt-2 space-y-1 font-mono text-[11px]">
            <div className="text-rose-300">v1 Raw JSON: 730.10 MB / 5.67s</div>
            <div className="text-cyan-300">v2 Cold Parquet: 1.25 MB (-99.83%)</div>
            <div className="text-emerald-400">v2 Warm Cache: 0.00 MB / 825 ms</div>
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-[#090d16]/60 p-3.5 text-xs">
          <div className="font-semibold text-white">Storage & compute optimization</div>
          <div className="mt-2 space-y-1 font-mono text-[11px] text-slate-300">
            <div>S3 telemetry: 243.37 MB to 26.81 MB</div>
            <div>Lambda compute: AWS Graviton ARM64</div>
            <div>API Gateway throttle: 20 req/s (burst 50)</div>
          </div>
        </div>

        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3.5 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
            <Award className="h-4 w-4" />
            Well-Architected score
          </div>
          <div className="mt-2 space-y-1 font-mono text-[11px] text-slate-100">
            <div>Maturity: 2.3/5 to 4.4/5</div>
            <div>High-risk findings: 5 High to 0 High</div>
            <div>Sustainability, Cost, Performance</div>
          </div>
        </div>
      </div>
    </div>
  );
};
