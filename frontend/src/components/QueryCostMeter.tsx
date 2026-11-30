import React, { useState } from "react";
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

  return (
    <div className="space-y-5 rounded-xl border border-white/[0.08] bg-[#19191b] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-medium text-[#ededed]">
            Live AWS Well-Architected proof
          </h3>
          <p className="mt-0.5 text-[13px] text-[#85858b]">
            Compare uncached partitioned Parquet scans against DynamoDB warm cache
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            className="h-9 cursor-pointer rounded-lg border border-white/[0.08] bg-[#141415] px-3 text-xs text-[#ededed] focus:outline-none"
          >
            <option value="ALL">All 12 buildings</option>
            {buildings.map((b) => (
              <option key={b.building_id} value={b.building_id}>
                {b.building_id} ({b.building_name})
              </option>
            ))}
          </select>

          <button
            onClick={() => onRunQuery(targetId === "ALL" ? null : targetId, true)}
            disabled={loading}
            className="h-9 cursor-pointer rounded-lg border border-white/[0.08] bg-[#232325] px-3 text-xs font-medium text-[#ededed] transition-colors duration-150 hover:bg-[#2c2c30] disabled:opacity-50"
          >
            Cold Parquet (?nocache=true)
          </button>

          <button
            onClick={() => onRunQuery(targetId === "ALL" ? null : targetId, false)}
            disabled={loading}
            className="h-9 cursor-pointer rounded-lg bg-[#ededed] px-3 text-xs font-medium text-[#141415] transition-colors duration-150 hover:bg-white disabled:opacity-50"
          >
            Warm Cache
          </button>
        </div>
      </div>

      {/* Live Readout Strip */}
      <div className="grid grid-cols-2 gap-4 border-y border-white/[0.08] py-4 sm:grid-cols-5">
        <div>
          <div className="text-xs text-[#85858b]">Data scanned</div>
          <div className="mt-1 font-mono text-xl font-medium text-[#ededed]">
            {metrics ? `${metrics.DataScannedMB.toFixed(2)} MB` : "0.00 MB"}
          </div>
        </div>

        <div>
          <div className="text-xs text-[#85858b]">Engine latency</div>
          <div className="mt-1 font-mono text-xl font-medium text-[#ededed]">
            {metrics ? `${metrics.EngineExecutionTimeInMillis.toLocaleString()} ms` : "0 ms"}
          </div>
        </div>

        <div>
          <div className="text-xs text-[#85858b]">Execution mode</div>
          <div className="mt-1 font-mono text-sm font-medium text-[#4cc38a]">
            {loading ? "Querying" : cacheStatus}
          </div>
        </div>

        <div>
          <div className="text-xs text-[#85858b]">Query cost</div>
          <div className="mt-1 font-mono text-xl font-medium text-[#4cc38a]">
            {metrics ? `$${metrics.EstimatedQueryCostUSD.toFixed(6)}` : "$0.000000"}
          </div>
        </div>

        <div>
          <div className="text-xs text-[#85858b]">Query carbon</div>
          <div className="mt-1 font-mono text-xl font-medium text-[#ededed]">
            {metrics ? `${metrics.EstimatedCO2Grams.toFixed(4)} g` : "0.0000 g"}
          </div>
        </div>
      </div>

      {/* Quiet Benchmark Summary */}
      <div className="grid grid-cols-1 gap-4 text-xs md:grid-cols-3">
        <div className="space-y-1 text-[#a1a1a6]">
          <div className="font-medium text-[#ededed]">Athena scan reduction</div>
          <div className="font-mono text-[11px]">v1 Raw JSON: 730.10 MB / 5.67s</div>
          <div className="font-mono text-[11px] text-[#4cc38a]">v2 Cold Parquet: 1.25 MB (-99.83%)</div>
          <div className="font-mono text-[11px]">v2 Warm Cache: 0.00 MB / 825 ms</div>
        </div>

        <div className="space-y-1 text-[#a1a1a6]">
          <div className="font-medium text-[#ededed]">Storage and compute</div>
          <div className="font-mono text-[11px]">S3 footprint: 243.37 MB to 26.81 MB</div>
          <div className="font-mono text-[11px]">Lambda: AWS Graviton ARM64</div>
          <div className="font-mono text-[11px]">API throttle: 20 req/s (burst 50)</div>
        </div>

        <div className="space-y-1 text-[#a1a1a6]">
          <div className="font-medium text-[#ededed]">Well-Architected audit</div>
          <div className="font-mono text-[11px] text-[#4cc38a]">Maturity score: 2.3/5 to 4.4/5</div>
          <div className="font-mono text-[11px]">High-risk findings: 5 High to 0 High</div>
          <div className="font-mono text-[11px]">Sustainability, Cost, Performance</div>
        </div>
      </div>
    </div>
  );
};
