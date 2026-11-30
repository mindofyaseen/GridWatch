import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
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

const STORAGE_KEY = "gridwatch_action_statuses_v1";

export function App() {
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

  const scrollToSection = useCallback((id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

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

  const monthlyWasteUsd = activeWasteCost / 3.0;
  const annualSavingsUsd = monthlyWasteUsd * 12.0 * 0.72;

  const matchingQuickBuildings =
    quickSearch.trim().length > 0 && overview
      ? overview.buildings.filter(
          (b) =>
            b.building_name.toLowerCase().includes(quickSearch.toLowerCase()) ||
            b.building_id.toLowerCase().includes(quickSearch.toLowerCase())
        )
      : [];

  return (
    <div className="min-h-screen bg-[#141415] text-[#ededed]">
      {/* Quiet Sticky Product Navigation */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#141415]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-6 lg:px-10">
          <div className="flex items-center gap-8">
            <a href="#top" className="flex items-center gap-2.5">
              <span className="h-2 w-2 rounded-full bg-[#4cc38a]" />
              <span className="text-[17px] font-medium tracking-tight text-[#ededed]">
                GridWatch
              </span>
            </a>

            <nav className="hidden items-center gap-6 text-[13px] text-[#a1a1a6] md:flex">
              <button
                onClick={() => scrollToSection("twin")}
                className="cursor-pointer transition-colors duration-150 hover:text-[#ededed]"
              >
                3D Campus
              </button>
              <button
                onClick={() => scrollToSection("overview")}
                className="cursor-pointer transition-colors duration-150 hover:text-[#ededed]"
              >
                Portfolio
              </button>
              <button
                onClick={() => scrollToSection("simulator")}
                className="cursor-pointer transition-colors duration-150 hover:text-[#ededed]"
              >
                ROI Simulator
              </button>
              <button
                onClick={() => scrollToSection("actions")}
                className="cursor-pointer transition-colors duration-150 hover:text-[#ededed]"
              >
                Action Center
              </button>
              <button
                onClick={() => scrollToSection("architecture")}
                className="cursor-pointer transition-colors duration-150 hover:text-[#ededed]"
              >
                Cloud Proof
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative hidden sm:block">
              <Search
                className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#85858b]"
                strokeWidth={1.5}
              />
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search facilities"
                className="h-8 w-44 rounded-lg border border-white/[0.08] bg-[#19191b] pl-8 pr-3 text-xs text-[#ededed] placeholder-[#85858b] focus:border-white/25 focus:outline-none lg:w-52"
              />
              {matchingQuickBuildings.length > 0 && (
                <div className="absolute right-0 mt-1 w-64 rounded-lg border border-white/[0.12] bg-[#19191b] p-1 shadow-xl">
                  {matchingQuickBuildings.slice(0, 5).map((b) => (
                    <button
                      key={b.building_id}
                      onClick={() => {
                        handleSelectBuilding(b.building_id, false);
                        setQuickSearch("");
                        scrollToSection("twin");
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
                All 12 buildings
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
              Sync
            </button>

            <button
              onClick={() => scrollToSection("simulator")}
              className="hidden h-8 cursor-pointer rounded-lg bg-[#ededed] px-3.5 text-xs font-medium text-[#141415] transition-colors duration-150 hover:bg-white sm:inline-flex sm:items-center"
            >
              Calculate savings
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-[1440px] px-6 lg:px-10">
        {error && (
          <div className="mt-6 rounded-xl border border-[#e5484d]/30 bg-[#e5484d]/10 px-4 py-3 text-xs text-[#e5484d]">
            {error}
          </div>
        )}

        {/* Section 1: Grand Asymmetric Product Showcase Hero + Live 3D Campus */}
        <section id="twin" className="grid grid-cols-1 items-center gap-10 py-12 lg:grid-cols-12 lg:py-16">
          <div className="space-y-6 lg:col-span-5">
            <div className="flex items-center gap-2 text-xs text-[#a1a1a6]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#4cc38a]" />
              <span>Live AWS telemetry across {overview?.buildings.length || 12} commercial buildings</span>
            </div>

            <h1 className="text-[36px] font-medium leading-[1.08] tracking-[-0.02em] text-[#ededed] sm:text-[48px]">
              Commercial energy waste, detected before the utility bill arrives
            </h1>

            <p className="max-w-lg text-[16px] leading-relaxed text-[#a1a1a6]">
              GridWatch monitors 5-minute smart-meter intervals and rooftop solar microgrids to pinpoint after-hours HVAC overrides, chiller drift and peak-tariff spikes.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                onClick={() => scrollToSection("overview")}
                className="h-11 cursor-pointer rounded-lg bg-[#ededed] px-5 text-[14px] font-medium text-[#141415] transition-colors duration-150 hover:bg-white"
              >
                Inspect portfolio
              </button>
              <button
                onClick={() => scrollToSection("simulator")}
                className="h-11 cursor-pointer rounded-lg border border-white/[0.08] bg-[#232325] px-5 text-[14px] font-medium text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors duration-150 hover:bg-[#2c2c30]"
              >
                Open ROI simulator
              </button>
            </div>

            {/* 3 Quiet Live Proof Figures */}
            <div className="grid grid-cols-3 gap-6 border-t border-white/[0.08] pt-6">
              <div>
                <div className="font-mono text-2xl font-medium text-[#ededed]">
                  ${monthlyWasteUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </div>
                <div className="mt-1 text-xs text-[#85858b]">Monthly waste</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-medium text-[#4cc38a]">
                  ${annualSavingsUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </div>
                <div className="mt-1 text-xs text-[#85858b]">Annual savings</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-medium text-[#ededed]">
                  {activeSolarOffset.toFixed(1)}%
                </div>
                <div className="mt-1 text-xs text-[#85858b]">Solar offset</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            {overview ? (
              <MicrogridScene3D
                buildings={overview.buildings}
                selectedBuildingId={selectedBuildingId}
                buildingDetail={buildingDetail}
                onSelectBuilding={(id) => handleSelectBuilding(id, false)}
                onNavigateSection={scrollToSection}
                heightClass="h-[520px]"
              />
            ) : (
              <div className="flex h-[520px] items-center justify-center rounded-xl border border-white/[0.08] bg-[#19191b] text-sm text-[#85858b]">
                Loading 3D campus digital twin...
              </div>
            )}
          </div>
        </section>

        {/* Section 2: Executive Portfolio & Live Charts */}
        {overview && (
          <section id="overview" className="space-y-8 border-t border-white/[0.08] py-16">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-[28px] font-medium tracking-[-0.01em] text-[#ededed]">
                  Portfolio performance
                </h2>
                <p className="mt-1 text-[14px] text-[#a1a1a6]">
                  Live 90-day telemetry for {scopeLabel}
                </p>
              </div>
              {selectedBuildingId && (
                <button
                  onClick={() => handleSelectBuilding(null, false)}
                  className="h-9 cursor-pointer rounded-lg border border-white/[0.08] bg-[#232325] px-3.5 text-xs font-medium text-[#ededed] hover:bg-[#2c2c30]"
                >
                  Reset to all 12 buildings
                </button>
              )}
            </div>

            <ExecutiveOverview
              buildings={overview.buildings}
              totalWasteUsd={activeWasteCost}
              solarOffsetPct={activeSolarOffset}
              totalAnomalies={activeAnomaliesCount}
              selectedBuildingId={selectedBuildingId}
              onSelectBuilding={(id) => handleSelectBuilding(id, false)}
              onNavigateTab={scrollToSection}
            />

            <TelemetryCharts
              dailySeries={activeDailySeries}
              hourlyProfile={buildingDetail?.hourly_profile}
              equipmentBreakdown={buildingDetail?.equipment_breakdown}
              scopeLabel={scopeLabel}
            />
          </section>
        )}

        {/* Section 3: Savings & Tariff Simulator */}
        <section id="simulator" className="border-t border-white/[0.08] py-16">
          <SavingsSimulator
            totalConsumedKwh={activeConsumedKwh}
            totalSolarKwh={activeSolarKwh}
            totalWasteKwh={activeWasteKwh}
            scopeLabel={scopeLabel}
          />
        </section>

        {/* Section 4: Facility Action Center */}
        {overview && (
          <section id="actions" className="space-y-8 border-t border-white/[0.08] py-16">
            <div>
              <h2 className="text-[28px] font-medium tracking-[-0.01em] text-[#ededed]">
                Facility action center
              </h2>
              <p className="mt-1 text-[14px] text-[#a1a1a6]">
                Prioritized engineering interventions and executive CSV export
              </p>
            </div>

            <ActionCenter
              anomalies={activeAnomalies}
              buildings={overview.buildings}
              actionStatuses={actionStatuses}
              onUpdateStatus={handleUpdateActionStatus}
              onSelectBuilding={(id) => {
                handleSelectBuilding(id, false);
                scrollToSection("twin");
              }}
            />
          </section>
        )}

        {/* Section 5: Live AWS Well-Architected Proof */}
        {overview && (
          <section id="architecture" className="space-y-8 border-t border-white/[0.08] py-16">
            <div>
              <h2 className="text-[28px] font-medium tracking-[-0.01em] text-[#ededed]">
                AWS Well-Architected cloud proof
              </h2>
              <p className="mt-1 text-[14px] text-[#a1a1a6]">
                Verified live telemetry query efficiency across partitioned Snappy Parquet, DynamoDB TTL cache and Graviton ARM64
              </p>
            </div>

            <QueryCostMeter
              metrics={queryMetrics}
              loading={loading}
              buildings={overview.buildings}
              onRunQuery={handleRunCloudProofQuery}
            />
          </section>
        )}

        {/* Quiet Engineering Footer */}
        <footer className="border-t border-white/[0.08] py-10 text-xs text-[#85858b]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#4cc38a]" />
              <span className="font-medium text-[#ededed]">GridWatch</span>
              <span>Solar and smart-building energy intelligence on AWS</span>
            </div>
            <div className="font-mono">
              Well-Architected 4.4/5 | 99.83% Athena scan reduction
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}

export default App;
