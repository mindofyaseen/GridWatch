import React, { useEffect, useState } from "react";
import { Play, Zap } from "lucide-react";
import { fetchDuel } from "../api";
import { BuildingSummary, DuelResponse } from "../types";
import { InfoTip } from "./InfoTip";

interface LiveAwsDuelProps {
  buildings: BuildingSummary[];
  autoRunNonce?: number;
}

export const LiveAwsDuel: React.FC<LiveAwsDuelProps> = ({ buildings, autoRunNonce = 0 }) => {
  const [selectedId, setSelectedId] = useState<string>("BLDG-01");
  const [loading, setLoading] = useState<boolean>(false);
  const [duel, setDuel] = useState<DuelResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runDuel = async (targetId = selectedId) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDuel(targetId);
      setDuel(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reach the live AWS duel endpoint. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (autoRunNonce > 0) {
      setSelectedId("BLDG-01");
      void runDuel("BLDG-01");
    }
  }, [autoRunNonce]);

  return (
    <div className="solar-card space-y-5 rounded-2xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-[#d97706]" strokeWidth={1.75} />
            <h3 className="text-base font-semibold text-[#0f2419]">
              Live in-browser AWS duel: v1 Raw JSON vs v2 Parquet
            </h3>
            <InfoTip
              term="Parquet + Partition Projection"
              explanation="Stores building data in compressed columns by building and date so AWS only reads what you ask for, cutting scans by 99.83%."
            />
            <InfoTip
              term="Warm Cache"
              explanation="Saves recent answers in DynamoDB for 5 minutes so repeat clicks return in milliseconds with zero Athena scan."
            />
          </div>
          <p className="mt-0.5 text-[13px] text-[#526058]">
            Execute a live side-by-side Athena and DynamoDB benchmark directly against deployed AWS infrastructure
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="h-9 cursor-pointer rounded-lg border border-[#0f2419]/15 bg-[#f7f6f2] px-3 text-xs text-[#0f2419] focus:outline-none"
          >
            {buildings.map((b) => (
              <option key={b.building_id} value={b.building_id}>
                {b.building_id} ({b.building_name})
              </option>
            ))}
          </select>

          <button
            onClick={() => void runDuel(selectedId)}
            disabled={loading}
            className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0f2419] px-4 text-xs font-medium text-white transition-colors duration-150 hover:bg-[#1a3a29] disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5 text-[#f59e0b]" strokeWidth={1.75} />
            {loading ? "Running live v1 Raw JSON vs v2 Parquet race on AWS Athena..." : "Run live v1 vs v2 duel"}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#dc2626]/30 bg-[#fef2f2] px-4 py-2.5 text-xs text-[#991b1b]">
          {error}
        </div>
      )}

      {duel ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {/* v1 Legacy Raw JSON */}
            <div className="rounded-xl border border-[#dc2626]/25 bg-[#fef2f2] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#991b1b]">
                  v1 Legacy Raw JSON
                </span>
                <span className="font-mono text-[11px] text-[#b91c1c]">Unpartitioned</span>
              </div>
              <div className="mt-3 font-mono text-2xl font-semibold text-[#991b1b]">
                {duel.v1_legacy_json.dataScannedMB.toFixed(2)} MB
              </div>
              <div className="mt-2 space-y-1 font-mono text-xs text-[#7f1d1d]">
                <div>Engine: {duel.v1_legacy_json.engineExecutionMs} ms</div>
                <div>Cost / 10k queries: ${(duel.v1_legacy_json.estimatedCostUsd * 10000).toFixed(2)}</div>
                <div>Carbon: {duel.v1_legacy_json.estimatedCo2Grams.toFixed(4)} g CO2</div>
              </div>
            </div>

            {/* v2 Cold Parquet */}
            <div className="rounded-xl border border-[#f59e0b]/35 bg-[#fffbeb] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#92400e]">
                  v2 Cold Parquet
                </span>
                <span className="rounded bg-[#fef3c7] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#d97706]">
                  -{duel.comparisons.coldScanReductionPct}% scan
                </span>
              </div>
              <div className="mt-3 font-mono text-2xl font-semibold text-[#92400e]">
                {duel.v2_cold_parquet.dataScannedMB.toFixed(2)} MB
              </div>
              <div className="mt-2 space-y-1 font-mono text-xs text-[#78350f]">
                <div>
                  Engine: {duel.v2_cold_parquet.engineExecutionMs} ms (-{duel.comparisons.coldLatencyReductionPct}%)
                </div>
                <div>Cost / 10k queries: ${(duel.v2_cold_parquet.estimatedCostUsd * 10000).toFixed(2)}</div>
                <div>
                  Carbon: {duel.v2_cold_parquet.estimatedCo2Grams.toFixed(4)} g (-{duel.comparisons.coldCo2ReductionPct}%)
                </div>
              </div>
            </div>

            {/* v2 Warm Cache */}
            <div className="rounded-xl border border-[#059669]/30 bg-[#ecfdf5] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#065f46]">
                  v2 Warm DynamoDB Cache
                </span>
                <span className="rounded bg-[#d1fae5] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#047857]">
                  -{duel.comparisons.warmScanReductionPct}% scan
                </span>
              </div>
              <div className="mt-3 font-mono text-2xl font-semibold text-[#065f46]">
                {duel.v2_warm_cache.dataScannedMB.toFixed(2)} MB
              </div>
              <div className="mt-2 space-y-1 font-mono text-xs text-[#064e3b]">
                <div>
                  Lookup: {duel.v2_warm_cache.engineExecutionMs} ms (-{duel.comparisons.warmLatencyReductionPct}%)
                </div>
                <div>Cost / 10k queries: $0.00 Athena</div>
                <div>
                  Carbon: {duel.v2_warm_cache.estimatedCo2Grams.toFixed(4)} g (-{duel.comparisons.warmCo2ReductionPct}%)
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-[#0f2419]/15 bg-[#f7f6f2] p-6 text-center text-xs text-[#526058]">
          Select any building above and click Run live v1 vs v2 duel to execute live Athena Raw JSON, Athena Snappy Parquet and DynamoDB Cache queries side by side.
        </div>
      )}
    </div>
  );
};
