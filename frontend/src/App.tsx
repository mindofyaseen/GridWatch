import React, { useCallback, useEffect, useState } from "react";
import { Compass, Printer, RefreshCw, Search, Sun } from "lucide-react";
import { fetchBuildingTelemetry, fetchOverview } from "./api";
import { ActionCenter, ActionStatus } from "./components/ActionCenter";
import { EsgBoardroomPanel } from "./components/EsgBoardroomPanel";
import { ExecutiveOverview } from "./components/ExecutiveOverview";
import { GuardrailsPanel } from "./components/GuardrailsPanel";
import { AppSectionId, JudgeTourOverlay } from "./components/JudgeTourOverlay";
import { LiveAwsDuel } from "./components/LiveAwsDuel";
import { MicrogridScene3D } from "./components/MicrogridScene3D";
import { QueryCostMeter } from "./components/QueryCostMeter";
import { SavingsSimulator } from "./components/SavingsSimulator";
import { SolarEnergyFlow } from "./components/SolarEnergyFlow";
import { TelemetryCharts } from "./components/TelemetryCharts";
import { WasteHeatmap } from "./components/WasteHeatmap";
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
  const [tourOpen, setTourOpen] = useState<boolean>(false);
  const [tourStep, setTourStep] = useState<number>(0);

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
    const mapped = id === "duel" ? "architecture" : id;
    const el = document.getElementById(mapped);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const handleTourNavigate = useCallback(
    (tab: AppSectionId) => {
      scrollToSection(tab);
    },
    [scrollToSection]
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
    <div className="min-h-screen bg-[#0B1120] text-slate-100">
      {/* Dark Industrial Flagship Navigation */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-800/90 bg-[#0B1120]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-6 lg:px-10">
          <div className="flex items-center gap-7">
            <a href="#top" className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#10B981] text-[#04140D]">
                <Sun className="h-4 w-4" strokeWidth={2.25} />
              </div>
              <span className="text-[17px] font-bold tracking-tight text-white">
                GridWatch
              </span>
              <span className="hidden rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#10B981] sm:inline">
                v4
              </span>
            </a>

            <nav className="hidden items-center gap-5 text-[13px] font-medium text-slate-400 lg:flex">
              <button
                onClick={() => scrollToSection("twin")}
                className="cursor-pointer transition-colors duration-150 hover:text-white"
              >
                3D Twin
              </button>
              <button
                onClick={() => scrollToSection("overview")}
                className="cursor-pointer transition-colors duration-150 hover:text-white"
              >
                Portfolio
              </button>
              <button
                onClick={() => scrollToSection("heatmap")}
                className="cursor-pointer transition-colors duration-150 hover:text-white"
              >
                12x24 Heatmap
              </button>
              <button
                onClick={() => scrollToSection("esg")}
                className="cursor-pointer transition-colors duration-150 hover:text-white"
              >
                ESG Brief
              </button>
              <button
                onClick={() => scrollToSection("actions")}
                className="cursor-pointer transition-colors duration-150 hover:text-white"
              >
                Actions
              </button>
              <button
                onClick={() => scrollToSection("architecture")}
                className="cursor-pointer transition-colors duration-150 hover:text-white"
              >
                Live AWS Duel
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative hidden sm:block">
              <Search
                className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500"
                strokeWidth={1.5}
              />
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search facilities"
                className="h-8 w-36 rounded-lg border border-slate-700 bg-[#111827] pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-[#10B981] focus:outline-none lg:w-44"
              />
              {matchingQuickBuildings.length > 0 && (
                <div className="absolute right-0 mt-1 w-64 rounded-xl border border-slate-700 bg-[#111827] p-1 shadow-2xl">
                  {matchingQuickBuildings.slice(0, 5).map((b) => (
                    <button
                      key={b.building_id}
                      onClick={() => {
                        handleSelectBuilding(b.building_id, false);
                        setQuickSearch("");
                        scrollToSection("twin");
                      }}
                      className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-slate-800"
                    >
                      <span className="font-medium text-white">{b.building_name}</span>
                      <span className="font-mono text-[11px] text-slate-400">{b.building_id}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {selectedBuildingId && (
              <button
                onClick={() => handleSelectBuilding(null, false)}
                className="h-8 cursor-pointer rounded-lg border border-slate-700 bg-[#111827] px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                All 12
              </button>
            )}

            <button
              onClick={() => {
                setTourStep(0);
                setTourOpen(true);
                scrollToSection("overview");
              }}
              className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[#10B981] px-3 text-xs font-semibold text-[#04140D] transition hover:bg-[#34D399]"
            >
              <Compass className="h-3.5 w-3.5" />
              Start 60s Guided Tour
            </button>

            <button
              onClick={() =>
                selectedBuildingId
                  ? handleSelectBuilding(selectedBuildingId, false)
                  : loadOverview(false)
              }
              disabled={loading}
              className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-3 text-xs font-medium text-slate-300 transition-colors duration-150 hover:text-white disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin text-[#10B981]" : ""}`}
                strokeWidth={1.5}
              />
              Sync
            </button>

            <button
              onClick={() => window.print()}
              className="hidden h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-2.5 text-xs font-medium text-slate-300 hover:text-white md:inline-flex"
            >
              <Printer className="h-3.5 w-3.5" strokeWidth={1.5} />
              Brief
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-[1440px] px-6 lg:px-10">
        {error && (
          <div className="mt-6 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 text-xs text-[#FCA5A5]">
            {error}
          </div>
        )}

        {/* Section 1: Flagship Product Showcase Hero + 24h Sun-Arc 3D Solar Campus */}
        <section id="twin" className="grid grid-cols-1 items-center gap-10 py-10 lg:grid-cols-12 lg:py-14">
          <div className="space-y-6 lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-3 py-1 text-xs font-medium text-[#10B981]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
              <span>Live AWS solar telemetry across {overview?.buildings.length || 12} facilities</span>
            </div>

            <h1 className="text-[34px] font-bold leading-[1.08] tracking-[-0.02em] text-white sm:text-[46px]">
              Commercial energy intelligence on Well-Architected AWS
            </h1>

            <p className="max-w-lg text-[15px] leading-relaxed text-slate-400">
              Explore a 24-hour sun-arc 3D campus twin, isolate after-hours HVAC waste across a 12x24 heatmap and prove 99.83% Athena scan reduction live on AWS.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={() => scrollToSection("overview")}
                className="h-11 cursor-pointer rounded-xl bg-[#10B981] px-5 text-[14px] font-semibold text-[#04140D] transition hover:bg-[#34D399]"
              >
                Inspect portfolio
              </button>
              <button
                onClick={() => scrollToSection("architecture")}
                className="h-11 cursor-pointer rounded-xl border border-slate-700 bg-[#111827] px-5 text-[14px] font-medium text-white transition hover:bg-slate-800"
              >
                Run live AWS duel
              </button>
            </div>

            {/* 3 Live Proof Figures */}
            <div className="grid grid-cols-3 gap-6 border-t border-slate-800 pt-6">
              <div>
                <div className="font-mono text-2xl font-bold text-[#EF4444]">
                  ${monthlyWasteUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </div>
                <div className="mt-1 text-xs text-slate-400">Monthly waste</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-bold text-[#10B981]">
                  ${annualSavingsUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </div>
                <div className="mt-1 text-xs text-slate-400">Annual savings</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-bold text-[#F59E0B]">
                  {activeSolarOffset.toFixed(1)}%
                </div>
                <div className="mt-1 text-xs text-slate-400">Solar offset</div>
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
                heightClass="h-[560px]"
              />
            ) : (
              <div className="solar-card flex h-[560px] animate-pulse items-center justify-center rounded-2xl text-sm text-slate-400">
                Loading 24-hour 3D solar campus twin...
              </div>
            )}
          </div>
        </section>

        {/* Section 2: Live Microgrid Energy Flow + Portfolio Performance */}
        {overview && (
          <section id="overview" className="space-y-8 border-t border-slate-800 py-14">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-[28px] font-bold tracking-tight text-white">
                  Portfolio performance
                </h2>
                <p className="mt-1 text-[14px] text-slate-400">
                  Live 90-day telemetry for {scopeLabel}
                </p>
              </div>
              {selectedBuildingId && (
                <button
                  onClick={() => handleSelectBuilding(null, false)}
                  className="no-print h-9 cursor-pointer rounded-lg border border-slate-700 bg-[#111827] px-3.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  Reset to all 12 buildings
                </button>
              )}
            </div>

            <SolarEnergyFlow
              consumedKwh={activeConsumedKwh}
              solarKwh={activeSolarKwh}
              wasteKwh={activeWasteKwh}
              wasteUsd={activeWasteCost}
              solarOffsetPct={activeSolarOffset}
              scopeLabel={scopeLabel}
            />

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

        {/* Section 3: 12x24 Energy Waste & Solar Offset Heatmap */}
        <section id="heatmap" className="border-t border-slate-800 py-14">
          <WasteHeatmap
            onSelectBuilding={(id) => {
              void handleSelectBuilding(id, false);
              scrollToSection("twin");
            }}
          />
        </section>

        {/* Section 4: Savings & Tariff Simulator */}
        <section id="simulator" className="border-t border-slate-800 py-14">
          <SavingsSimulator
            totalConsumedKwh={activeConsumedKwh}
            totalSolarKwh={activeSolarKwh}
            totalWasteKwh={activeWasteKwh}
            scopeLabel={scopeLabel}
          />
        </section>

        {/* Section 5: Facility Action Center */}
        {overview && (
          <section id="actions" className="space-y-8 border-t border-slate-800 py-14">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-[28px] font-bold tracking-tight text-white">
                  Facility action center
                </h2>
                <p className="mt-1 text-[14px] text-slate-400">
                  Prioritized engineering interventions, executive CSV export and print brief
                </p>
              </div>
              <button
                onClick={() => window.print()}
                className="no-print flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-3.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <Printer className="h-3.5 w-3.5" strokeWidth={1.5} />
                Print / Save Executive PDF Brief
              </button>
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

        {/* Section 6: Dual-Carbon ESG Boardroom Report */}
        <section id="esg" className="border-t border-slate-800 py-14">
          <EsgBoardroomPanel />
        </section>

        {/* Section 7: Live AWS Duel Arena, 10/10 Guardrails & Cloud Proof */}
        {overview && (
          <section id="architecture" className="space-y-8 border-t border-slate-800 py-14">
            <div>
              <h2 className="text-[28px] font-bold tracking-tight text-white">
                AWS Well-Architected duel and 10/10 guardrails
              </h2>
              <p className="mt-1 text-[14px] text-slate-400">
                Verified live telemetry efficiency across partitioned Snappy Parquet, DynamoDB TTL cache and Graviton ARM64
              </p>
            </div>

            <LiveAwsDuel buildings={overview.buildings} />

            <GuardrailsPanel />

            <QueryCostMeter
              metrics={queryMetrics}
              loading={loading}
              buildings={overview.buildings}
              onRunQuery={handleRunCloudProofQuery}
            />
          </section>
        )}

        <footer className="no-print border-t border-slate-800 py-10 text-xs text-slate-400">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="h-2 w-2 rounded-full bg-[#10B981]" />
              <span className="font-semibold text-white">GridWatch</span>
              <span>Commercial solar and smart-building energy intelligence on AWS</span>
            </div>
            <div className="font-mono text-[#10B981]">
              Well-Architected Flagship v4 | 99.83% Athena scan reduction | 0 Open Findings
            </div>
          </div>
        </footer>
      </main>

      <JudgeTourOverlay
        open={tourOpen}
        stepIndex={tourStep}
        onStepChange={setTourStep}
        onNavigateTab={handleTourNavigate}
        onClose={() => setTourOpen(false)}
      />
    </div>
  );
}

export default App;
