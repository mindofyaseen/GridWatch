import React, { useCallback, useEffect, useState } from "react";
import { Building2, RefreshCw, Zap } from "lucide-react";
import { fetchBuildingTelemetry, fetchOverview } from "./api";
import { AnomalyFeed } from "./components/AnomalyFeed";
import { KpiCards } from "./components/KpiCards";
import { MicrogridScene3D } from "./components/MicrogridScene3D";
import { QueryCostMeter } from "./components/QueryCostMeter";
import { TelemetryCharts } from "./components/TelemetryCharts";
import {
  BuildingTelemetryResponse,
  OverviewResponse,
  QueryMetrics,
} from "./types";

export function App() {
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [buildingDetail, setBuildingDetail] = useState<BuildingTelemetryResponse | null>(null);
  const [queryMetrics, setQueryMetrics] = useState<QueryMetrics | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async (nocache = false) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOverview(nocache);
      setOverview(data);
      setQueryMetrics(data.query_metrics);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load overview telemetry.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview(false);
  }, [loadOverview]);

  const handleSelectBuilding = useCallback(
    async (buildingId: string | null, nocache = false) => {
      setSelectedBuildingId(buildingId);
      if (!buildingId) {
        setBuildingDetail(null);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const detail = await fetchBuildingTelemetry(buildingId, nocache);
        setBuildingDetail(detail);
        setQueryMetrics(detail.query_metrics);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load building telemetry.");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const handleRunColdQuery = useCallback(() => {
    if (selectedBuildingId) {
      handleSelectBuilding(selectedBuildingId, true);
    } else {
      loadOverview(true);
    }
  }, [selectedBuildingId, handleSelectBuilding, loadOverview]);

  const selectedBuildingMeta = overview?.buildings.find(
    (b) => b.building_id === selectedBuildingId
  );

  const scopeLabel = selectedBuildingMeta
    ? selectedBuildingMeta.building_name
    : "All 12 Commercial Buildings";

  const activeWasteKwh = buildingDetail
    ? buildingDetail.summary.waste_kwh
    : overview?.summary.total_waste_kwh || 0;

  const activeSolarOffset = buildingDetail
    ? buildingDetail.summary.solar_offset_pct
    : overview?.summary.solar_offset_pct || 0;

  const activeWasteCost = buildingDetail
    ? buildingDetail.summary.waste_cost_usd
    : overview?.summary.total_waste_cost_usd || 0;

  const activeAnomaliesCount = buildingDetail
    ? buildingDetail.summary.anomaly_count
    : overview?.summary.anomaly_count || 0;

  const activeDailySeries = buildingDetail
    ? buildingDetail.daily_series
    : overview?.daily_series || [];

  const activeAnomalies = buildingDetail
    ? buildingDetail.anomalies
    : overview?.anomalies || [];

  return (
    <div className="min-h-screen bg-[#070b12] text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#070b12]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-500/40 bg-cyan-500/10 text-cyan-400">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-white">GridWatch</h1>
                <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-emerald-300">
                  Well-Architected v2
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Solar Microgrid & Commercial Building Energy Waste Command Center
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {overview && (
              <div className="hidden items-center gap-2 rounded-lg border border-slate-800 bg-[#0d1421] px-3 py-1.5 text-xs text-slate-300 md:flex">
                <Building2 className="h-3.5 w-3.5 text-cyan-400" />
                <span>Scope:</span>
                <span className="font-semibold text-white">{scopeLabel}</span>
              </div>
            )}
            <button
              onClick={() =>
                selectedBuildingId
                  ? handleSelectBuilding(selectedBuildingId, false)
                  : loadOverview(false)
              }
              disabled={loading}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-500/50 hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-cyan-400" : ""}`} />
              Refresh Telemetry
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        <KpiCards
          wasteKwh={activeWasteKwh}
          solarOffsetPct={activeSolarOffset}
          wasteCostUsd={activeWasteCost}
          anomalyCount={activeAnomaliesCount}
          scopeLabel={scopeLabel}
        />

        {overview && (
          <MicrogridScene3D
            buildings={overview.buildings}
            selectedBuildingId={selectedBuildingId}
            onSelectBuilding={(id) => handleSelectBuilding(id, false)}
          />
        )}

        <QueryCostMeter
          metrics={queryMetrics}
          loading={loading}
          onRunColdQuery={handleRunColdQuery}
        />

        <TelemetryCharts
          dailySeries={activeDailySeries}
          hourlyProfile={buildingDetail?.hourly_profile}
          equipmentBreakdown={buildingDetail?.equipment_breakdown}
          scopeLabel={scopeLabel}
        />

        {overview && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-4">
              <h3 className="mb-3 text-sm font-semibold text-slate-100">
                Building Portfolio Status
              </h3>
              <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
                {overview.buildings.map((b) => {
                  const isSel = selectedBuildingId === b.building_id;
                  const dotColor =
                    b.status === "critical"
                      ? "bg-rose-400"
                      : b.status === "drift"
                      ? "bg-amber-400"
                      : "bg-emerald-400";
                  return (
                    <button
                      key={b.building_id}
                      onClick={() => handleSelectBuilding(b.building_id, false)}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left transition ${
                        isSel
                          ? "border-cyan-500 bg-cyan-950/40"
                          : "border-slate-800 bg-slate-950/50 hover:border-slate-700"
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${dotColor}`} />
                          <span className="text-xs font-semibold text-slate-100">
                            {b.building_name}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {b.building_type} | {b.region_zone}
                        </div>
                      </div>
                      <div className="text-right font-mono text-xs">
                        <div className="text-rose-300">
                          {b.waste_kwh.toLocaleString()} kWh
                        </div>
                        <div className="text-[10px] text-emerald-400">
                          {b.solar_offset_pct}% solar
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-2">
              <AnomalyFeed
                anomalies={activeAnomalies}
                onSelectBuilding={(id) => handleSelectBuilding(id, false)}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
