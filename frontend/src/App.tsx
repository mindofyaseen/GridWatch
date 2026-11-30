import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Award,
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
    <div className="flex min-h-screen flex-col bg-[#090d16] text-slate-100 lg:flex-row">
      {/* Left Command Rail (Desktop) */}
      <aside className="flex w-full shrink-0 flex-col justify-between border-b border-white/[0.08] bg-[#0b101b] p-4 lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:border-b-0 lg:border-r">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white">GridWatch</h1>
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-400">
                <Activity className="h-3 w-3" />
                <span>{error ? "API disconnected" : "Live AWS connected"}</span>
              </div>
            </div>
          </div>

          <nav className="mt-6 flex gap-1.5 overflow-x-auto lg:flex-col">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex shrink-0 cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition ${
                    isActive
                      ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                      : "text-slate-400 border border-transparent hover:bg-white/[0.04] hover:text-slate-100"
                  }`}
                >
                  <Icon className={`h-4 w-4 ${isActive ? "text-emerald-400" : "text-slate-500"}`} />
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Scope Selector */}
          {overview && (
            <div className="mt-6 hidden border-t border-white/[0.08] pt-5 lg:block">
              <label className="block text-xs font-medium text-slate-400">
                Active facility scope
              </label>
              <select
                value={selectedBuildingId || "ALL"}
                onChange={(e) =>
                  handleSelectBuilding(e.target.value === "ALL" ? null : e.target.value, false)
                }
                className="mt-2 w-full cursor-pointer rounded-xl border border-white/10 bg-[#090d16] px-3 py-2 text-xs text-slate-200 focus:border-emerald-500/60 focus:outline-none"
              >
                <option value="ALL">All 12 Commercial Buildings</option>
                {overview.buildings.map((b) => (
                  <option key={b.building_id} value={b.building_id}>
                    {b.building_name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Bottom Well-Architected Badge */}
        <div className="mt-4 hidden rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 text-xs lg:block">
          <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
            <Award className="h-3.5 w-3.5" />
            <span>Well-Architected 4.4/5</span>
          </div>
          <div className="mt-1 font-mono text-[11px] text-slate-400">
            99.83% Athena scan drop
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1">
        <header className="sticky top-0 z-20 border-b border-white/[0.08] bg-[#090d16]/85 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-white">
                {tabs.find((t) => t.id === activeTab)?.label}
              </div>
              <div className="text-xs text-slate-400">
                Viewing telemetry for <span className="text-emerald-400">{scopeLabel}</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder="Jump to building..."
                  className="w-44 rounded-xl border border-white/10 bg-[#0b101b] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500/60 focus:outline-none sm:w-56"
                />
                {matchingQuickBuildings.length > 0 && (
                  <div className="absolute right-0 mt-1 w-64 rounded-xl border border-white/15 bg-slate-950 p-1 shadow-2xl">
                    {matchingQuickBuildings.slice(0, 5).map((b) => (
                      <button
                        key={b.building_id}
                        onClick={() => {
                          handleSelectBuilding(b.building_id, false);
                          setQuickSearch("");
                        }}
                        className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-white/10"
                      >
                        <span className="font-medium text-slate-100">{b.building_name}</span>
                        <span className="font-mono text-[10px] text-emerald-400">{b.building_id}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {selectedBuildingId && (
                <button
                  onClick={() => handleSelectBuilding(null, false)}
                  className="cursor-pointer rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                >
                  Reset Scope
                </button>
              )}

              <button
                onClick={() =>
                  selectedBuildingId
                    ? handleSelectBuilding(selectedBuildingId, false)
                    : loadOverview(false)
                }
                disabled={loading}
                className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/[0.08] disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-emerald-400" : ""}`} />
                Refresh
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          )}

          {activeTab === "overview" && overview && (
            <div className="space-y-6">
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
            <div className="space-y-6">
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
            <div className="space-y-6">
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
    </div>
  );
}

export default App;
