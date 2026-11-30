import React, { useCallback, useEffect, useState } from "react";
import {
  Box,
  Calculator,
  LayoutDashboard,
  RefreshCw,
  Search,
  ShieldCheck,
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

  const tabs: { id: TabId; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: string | number }> }[] = [
    { id: "overview", label: "Executive overview", icon: LayoutDashboard },
    { id: "twin", label: "3D campus twin", icon: Box },
    { id: "simulator", label: "Savings simulator", icon: Calculator },
    { id: "actions", label: "Action center", icon: ShieldCheck },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#141415] text-[#ededed] lg:flex-row">
      {/* Graphite Left Sidebar */}
      <aside className="flex w-full shrink-0 flex-col justify-between border-b border-white/[0.08] bg-[#0f0f10] p-4 lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:border-b-0 lg:border-r">
        <div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-2 w-2 rounded-full bg-[#4cc38a]" />
              <span className="text-[17px] font-medium tracking-tight text-[#ededed]">
                GridWatch
              </span>
            </div>
            <span className="font-mono text-[11px] text-[#85858b]">
              {error ? "Offline" : "Live"}
            </span>
          </div>

          <nav className="mt-6 flex gap-1 overflow-x-auto lg:flex-col">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex h-9 shrink-0 cursor-pointer items-center gap-2.5 rounded-lg px-3 text-left text-[13px] font-medium transition-colors duration-150 ${
                    isActive
                      ? "bg-[#232325] text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                      : "text-[#a1a1a6] hover:bg-[#19191b] hover:text-[#ededed]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0 text-[#85858b]" strokeWidth={1.5} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {overview && (
            <div className="mt-6 hidden border-t border-white/[0.08] pt-5 lg:block">
              <label className="block text-xs text-[#85858b]">
                Facility scope
              </label>
              <select
                value={selectedBuildingId || "ALL"}
                onChange={(e) =>
                  handleSelectBuilding(e.target.value === "ALL" ? null : e.target.value, false)
                }
                className="mt-2 h-9 w-full cursor-pointer rounded-lg border border-white/[0.08] bg-[#141415] px-2.5 text-xs text-[#ededed] focus:border-white/25 focus:outline-none"
              >
                <option value="ALL">All 12 facilities</option>
                {overview.buildings.map((b) => (
                  <option key={b.building_id} value={b.building_id}>
                    {b.building_name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="mt-4 hidden border-t border-white/[0.08] pt-4 text-xs text-[#85858b] lg:block">
          <div className="flex items-center justify-between">
            <span>Well-Architected</span>
            <span className="font-mono text-[#4cc38a]">4.4 / 5</span>
          </div>
          <div className="mt-1 font-mono text-[11px]">99.83% scan drop</div>
        </div>
      </aside>

      {/* Fluid Main Workspace */}
      <div className="flex-1">
        <header className="sticky top-0 z-20 flex h-14 items-center border-b border-white/[0.08] bg-[#141415]/95 px-6 backdrop-blur">
          <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-[13px]">
              <span className="font-medium text-[#ededed]">
                {tabs.find((t) => t.id === activeTab)?.label}
              </span>
              <span className="text-[#85858b]">/</span>
              <span className="text-[#a1a1a6]">{scopeLabel}</span>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#85858b]"
                  strokeWidth={1.5}
                />
                <input
                  type="text"
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder="Search"
                  className="h-8 w-40 rounded-lg border border-white/[0.08] bg-[#19191b] pl-8 pr-3 text-xs text-[#ededed] placeholder-[#85858b] focus:border-white/25 focus:outline-none sm:w-52"
                />
                {matchingQuickBuildings.length > 0 && (
                  <div className="absolute right-0 mt-1 w-60 rounded-lg border border-white/[0.12] bg-[#19191b] p-1 shadow-xl">
                    {matchingQuickBuildings.slice(0, 5).map((b) => (
                      <button
                        key={b.building_id}
                        onClick={() => {
                          handleSelectBuilding(b.building_id, false);
                          setQuickSearch("");
                        }}
                        className="flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-[#232325]"
                      >
                        <span className="text-[#ededed]">{b.building_name}</span>
                        <span className="font-mono text-[11px] text-[#85858b]">{b.building_id}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {selectedBuildingId && (
                <button
                  onClick={() => handleSelectBuilding(null, false)}
                  className="h-8 cursor-pointer rounded-lg border border-white/[0.08] bg-[#232325] px-2.5 text-xs text-[#ededed] hover:bg-[#2c2c30]"
                >
                  Reset
                </button>
              )}

              <button
                onClick={() =>
                  selectedBuildingId
                    ? handleSelectBuilding(selectedBuildingId, false)
                    : loadOverview(false)
                }
                disabled={loading}
                className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#19191b] px-3 text-xs text-[#a1a1a6] transition-colors duration-150 hover:text-[#ededed] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? "animate-spin text-[#4cc38a]" : ""}`}
                  strokeWidth={1.5}
                />
                Refresh
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] space-y-6 p-6">
          {error && (
            <div className="rounded-xl border border-[#e5484d]/30 bg-[#e5484d]/10 px-4 py-3 text-xs text-[#e5484d]">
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
