import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Box,
  Calculator,
  LayoutDashboard,
  RefreshCw,
  Search,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { fetchBuildingTelemetry, fetchOverview } from "./api";
import { ActionCenter, ActionStatus } from "./components/ActionCenter";
import { ExecutiveOverview } from "./components/ExecutiveOverview";
import { MicrogridScene3D } from "./components/MicrogridScene3D";
import { QueryCostMeter } from "./components/QueryCostMeter";
import { SavingsSimulator } from "./components/SavingsSimulator";
import { TelemetryCharts } from "./components/TelemetryCharts";
import {
  BuildingTelemetryResponse,
  OverviewResponse,
  QueryMetrics,
} from "./types";

type TabId = "overview" | "twin" | "simulator" | "actions";

const STORAGE_KEY = "gridwatch_action_statuses_v1";

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [buildingDetail, setBuildingDetail] = useState<BuildingTelemetryResponse | null>(null);
  const [queryMetrics, setQueryMetrics] = useState<QueryMetrics | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [quickSearch, setQuickSearch] = useState<string>("");

  const [actionStatuses, setActionStatuses] = useState<Record<string, ActionStatus>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const handleUpdateActionStatus = useCallback((key: string, status: ActionStatus) => {
    setActionStatuses((prev) => {
      const next = { ...prev, [key]: status };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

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

  const handleRunCloudProofQuery = useCallback(
    (targetBuildingId: string | null, nocache: boolean) => {
      if (targetBuildingId) {
        handleSelectBuilding(targetBuildingId, nocache);
      } else {
        loadOverview(nocache);
      }
    },
    [handleSelectBuilding, loadOverview]
  );

  const selectedBuildingMeta = overview?.buildings.find(
    (b) => b.building_id === selectedBuildingId
  );

  const scopeLabel = selectedBuildingMeta
    ? selectedBuildingMeta.building_name
    : "All 12 Commercial Buildings";

  const activeConsumedKwh = buildingDetail
    ? buildingDetail.summary.consumed_kwh
    : overview?.summary.total_consumed_kwh || 0;

  const activeSolarKwh = buildingDetail
    ? buildingDetail.summary.solar_generated_kwh
    : overview?.summary.total_solar_kwh || 0;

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

  const matchingQuickBuildings =
    quickSearch.trim().length > 0 && overview
      ? overview.buildings.filter(
          (b) =>
            b.building_name.toLowerCase().includes(quickSearch.toLowerCase()) ||
            b.building_id.toLowerCase().includes(quickSearch.toLowerCase())
        )
      : [];

  const tabs: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: "overview", label: "Executive Overview", icon: LayoutDashboard },
    { id: "twin", label: "3D Campus Digital Twin", icon: Box },
    { id: "simulator", label: "Savings & Tariff Simulator", icon: Calculator },
    { id: "actions", label: "Action Center & Cloud Proof", icon: ShieldCheck },
  ];

  return (
    <div className="min-h-screen bg-[#070b12] text-slate-100">
      {/* Persistent Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#070b12]/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-500/40 bg-cyan-500/10 text-cyan-400">
                <Zap className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg font-bold tracking-tight text-white">GridWatch</h1>
                  <span className="flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] uppercase text-emerald-300">
                    <Activity className="h-3 w-3" />
                    {error ? "API Error" : "Live AWS Connected"}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Solar Microgrid & Commercial Building Energy Waste SaaS
                </p>
              </div>
            </div>

            {/* Quick Building Search & Refresh */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder="Jump to building..."
                  className="w-48 rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
                />
                {matchingQuickBuildings.length > 0 && (
                  <div className="absolute right-0 mt-1 w-64 rounded-lg border border-slate-700 bg-slate-950 p-1 shadow-2xl">
                    {matchingQuickBuildings.slice(0, 5).map((b) => (
                      <button
                        key={b.building_id}
                        onClick={() => {
                          handleSelectBuilding(b.building_id, false);
                          setQuickSearch("");
                        }}
                        className="flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-xs hover:bg-slate-800"
                      >
                        <span className="font-medium text-slate-100">{b.building_name}</span>
                        <span className="font-mono text-[10px] text-cyan-400">{b.building_id}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {selectedBuildingId && (
                <button
                  onClick={() => handleSelectBuilding(null, false)}
                  className="rounded-lg border border-cyan-500/40 bg-cyan-950/60 px-2.5 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-900/70"
                >
                  Scope: {selectedBuildingId} (Reset)
                </button>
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
                Refresh
              </button>
            </div>
          </div>

          {/* 4 Interactive SaaS View Tabs */}
          <nav className="mt-3 flex flex-wrap gap-2">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
                    isActive
                      ? "border-cyan-500/60 bg-cyan-500/15 text-white"
                      : "border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${isActive ? "text-cyan-400" : ""}`} />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        {activeTab === "overview" && overview && (
          <div className="space-y-5">
            <ExecutiveOverview
              buildings={overview.buildings}
              totalWasteUsd={activeWasteCost}
              solarOffsetPct={activeSolarOffset}
              totalAnomalies={activeAnomaliesCount}
              selectedBuildingId={selectedBuildingId}
              onSelectBuilding={(id) => handleSelectBuilding(id, false)}
              onNavigateTab={(t) => setActiveTab(t)}
            />
            <TelemetryCharts
              dailySeries={activeDailySeries}
              hourlyProfile={buildingDetail?.hourly_profile}
              equipmentBreakdown={buildingDetail?.equipment_breakdown}
              scopeLabel={scopeLabel}
            />
          </div>
        )}

        {activeTab === "twin" && overview && (
          <div className="space-y-5">
            <MicrogridScene3D
              buildings={overview.buildings}
              selectedBuildingId={selectedBuildingId}
              buildingDetail={buildingDetail}
              onSelectBuilding={(id) => handleSelectBuilding(id, false)}
              onNavigateTab={(t) => setActiveTab(t)}
            />
            <TelemetryCharts
              dailySeries={activeDailySeries}
              hourlyProfile={buildingDetail?.hourly_profile}
              equipmentBreakdown={buildingDetail?.equipment_breakdown}
              scopeLabel={scopeLabel}
            />
          </div>
        )}

        {activeTab === "simulator" && (
          <SavingsSimulator
            totalConsumedKwh={activeConsumedKwh}
            totalSolarKwh={activeSolarKwh}
            totalWasteKwh={activeWasteKwh}
            scopeLabel={scopeLabel}
          />
        )}

        {activeTab === "actions" && overview && (
          <div className="space-y-5">
            <QueryCostMeter
              metrics={queryMetrics}
              loading={loading}
              buildings={overview.buildings}
              onRunQuery={handleRunCloudProofQuery}
            />
            <ActionCenter
              anomalies={activeAnomalies}
              buildings={overview.buildings}
              actionStatuses={actionStatuses}
              onUpdateStatus={handleUpdateActionStatus}
              onSelectBuilding={(id) => {
                handleSelectBuilding(id, false);
                setActiveTab("twin");
              }}
            />
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
