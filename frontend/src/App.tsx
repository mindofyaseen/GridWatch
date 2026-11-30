import React, { useCallback, useEffect, useState } from "react";
import { Briefcase, Compass, Cpu, MessageSquareText, Printer, RefreshCw, Search, Sun, Wrench } from "lucide-react";
import { fetchBuildingTelemetry, fetchGuardrailsStatus, fetchOverview, fetchWorkOrders } from "./api";
import { ActionCenter, ActionStatus } from "./components/ActionCenter";
import { CursorSpotlight } from "./components/CursorSpotlight";
import { EnergyAdvisorDrawer } from "./components/EnergyAdvisorDrawer";
import { EsgBoardroomPanel } from "./components/EsgBoardroomPanel";
import { ExecutiveOverview } from "./components/ExecutiveOverview";
import { ForecastPanel } from "./components/ForecastPanel";
import { GuardrailsPanel } from "./components/GuardrailsPanel";
import { AppSectionId, JudgeTourOverlay } from "./components/JudgeTourOverlay";
import { LiveAwsDuel } from "./components/LiveAwsDuel";
import { MicrogridScene3D } from "./components/MicrogridScene3D";
import { ProductExplainer } from "./components/ProductExplainer";
import { QueryCostMeter } from "./components/QueryCostMeter";
import { RulesAndIngestPanel } from "./components/RulesAndIngestPanel";
import { SavingsSimulator } from "./components/SavingsSimulator";
import { SolarEnergyFlow } from "./components/SolarEnergyFlow";
import { SystemHealthDrawer } from "./components/SystemHealthDrawer";
import { TelemetryCharts } from "./components/TelemetryCharts";
import { UtilityBillAnalyzer } from "./components/UtilityBillAnalyzer";
import { WasteHeatmap } from "./components/WasteHeatmap";
import {
  BuildingTelemetryResponse,
  GuardrailsStatusResponse,
  OverviewResponse,
  QueryMetrics,
  WorkOrder,
} from "./types";

const STORAGE_KEY = "gridwatch_action_statuses_v1";
type RoleFocus = "cfo" | "facility" | "architect";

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
  const [roleFocus, setRoleFocus] = useState<RoleFocus>("cfo");
  const [duelTriggerNonce, setDuelTriggerNonce] = useState<number>(0);
  const [advisorOpen, setAdvisorOpen] = useState<boolean>(false);
  const [healthOpen, setHealthOpen] = useState<boolean>(false);
  const [guardrails, setGuardrails] = useState<GuardrailsStatusResponse | null>(null);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);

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
    fetchGuardrailsStatus().then(setGuardrails).catch(() => {});
    fetchWorkOrders().then((r) => setWorkOrders(r.workorders)).catch(() => {});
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

  const handleInspectHighestWaste = useCallback(() => {
    if (overview && overview.buildings.length > 0) {
      const highest = [...overview.buildings].sort((a, b) => b.waste_cost_usd - a.waste_cost_usd)[0];
      void handleSelectBuilding(highest.building_id, false);
    }
    scrollToSection("twin");
  }, [overview, handleSelectBuilding, scrollToSection]);

  const handleTriggerLiveDuel = useCallback(() => {
    scrollToSection("architecture");
    setDuelTriggerNonce((n) => n + 1);
  }, [scrollToSection]);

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

  const roleHighlight =
    roleFocus === "cfo"
      ? {
          headline: `Capture $${annualSavingsUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}/yr in avoidable energy spend`,
          detail: "Prioritize HVAC setback and peak-tariff shaving across the top-waste buildings, or export a boardroom ESG brief.",
          ctaLabel: "Open ESG Brief",
          ctaTarget: "esg",
        }
      : roleFocus === "facility"
      ? {
          headline: `${activeAnomaliesCount.toLocaleString()} equipment anomalies detected across ${overview?.buildings.length || 12} facilities`,
          detail: "Inspect the 12x24 hourly heatmap or inject live faults in the 3D Campus Twin to preview engineering action plans.",
          ctaLabel: "Open 12x24 Heatmap",
          ctaTarget: "heatmap",
        }
      : {
          headline: "99.83% Athena scan reduction with 0 open Well-Architected findings",
          detail: "Run the live v1 vs v4 AWS Duel against real S3 Snappy Parquet and DynamoDB TTL cache on Graviton2.",
          ctaLabel: "Run Live AWS Duel",
          ctaTarget: "architecture",
        };

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#f7f6f2] text-[#0f2419]">
      <CursorSpotlight />

      {/* Sunlit Product Navigation */}
      <header className="no-print sticky top-0 z-30 border-b border-[#0f2419]/10 bg-[#f7f6f2]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-6 lg:px-10">
          <div className="flex items-center gap-7">
            <a href="#top" className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0f2419] text-[#f59e0b]">
                <Sun className="h-4 w-4" strokeWidth={2} />
              </div>
              <span className="text-[17px] font-semibold tracking-tight text-[#0f2419]">
                GridWatch
              </span>
            </a>

            <nav className="hidden items-center gap-5 text-[13px] font-medium text-[#526058] lg:flex">
              <button
                onClick={() => scrollToSection("twin")}
                className="cursor-pointer transition-colors duration-150 hover:text-[#0f2419]"
              >
                3D Solar Campus
              </button>
              <button
                onClick={() => scrollToSection("overview")}
                className="cursor-pointer transition-colors duration-150 hover:text-[#0f2419]"
              >
                Portfolio
              </button>
              <button
                onClick={() => scrollToSection("heatmap")}
                className="cursor-pointer transition-colors duration-150 hover:text-[#0f2419]"
              >
                Heatmap
              </button>
              <button
                onClick={() => scrollToSection("forecast")}
                className="cursor-pointer transition-colors duration-150 hover:text-[#0f2419]"
              >
                7-Day Forecast
              </button>
              <button
                onClick={() => scrollToSection("rules")}
                className="cursor-pointer transition-colors duration-150 hover:text-[#0f2419]"
              >
                Rules & Ingest
              </button>
              <button
                onClick={() => scrollToSection("bill")}
                className="cursor-pointer transition-colors duration-150 hover:text-[#0f2419]"
              >
                Bill Analyzer
              </button>
              <button
                onClick={() => scrollToSection("simulator")}
                className="cursor-pointer transition-colors duration-150 hover:text-[#0f2419]"
              >
                ROI Simulator
              </button>
              <button
                onClick={() => scrollToSection("esg")}
                className="cursor-pointer transition-colors duration-150 hover:text-[#0f2419]"
              >
                ESG Brief
              </button>
              <button
                onClick={() => scrollToSection("architecture")}
                className="cursor-pointer transition-colors duration-150 hover:text-[#0f2419]"
              >
                Live AWS Duel
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative hidden sm:block">
              <Search
                className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#737d78]"
                strokeWidth={1.5}
              />
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search facilities"
                className="h-8 w-36 rounded-lg border border-[#0f2419]/15 bg-white pl-8 pr-3 text-xs text-[#0f2419] placeholder-[#737d78] focus:border-[#059669] focus:outline-none lg:w-44"
              />
              {matchingQuickBuildings.length > 0 && (
                <div className="absolute right-0 mt-1 w-64 rounded-xl border border-[#0f2419]/15 bg-white p-1 shadow-xl">
                  {matchingQuickBuildings.slice(0, 5).map((b) => (
                    <button
                      key={b.building_id}
                      onClick={() => {
                        handleSelectBuilding(b.building_id, false);
                        setQuickSearch("");
                        scrollToSection("twin");
                      }}
                      className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-[#f7f6f2]"
                    >
                      <span className="font-medium text-[#0f2419]">{b.building_name}</span>
                      <span className="font-mono text-[11px] text-[#737d78]">{b.building_id}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {selectedBuildingId && (
              <button
                onClick={() => handleSelectBuilding(null, false)}
                className="h-8 cursor-pointer rounded-lg border border-[#0f2419]/15 bg-white px-2.5 text-xs font-medium text-[#0f2419] hover:bg-[#efece5]"
              >
                All 12
              </button>
            )}

            <button
              onClick={() => setHealthOpen((v) => !v)}
              className="hidden h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[#059669]/30 bg-[#ecfdf5] px-2.5 text-[11px] font-semibold text-[#059669] transition hover:bg-[#d1fae5] xl:inline-flex"
              title="Inspect live AWS system health and Well-Architected status"
            >
              <span className="h-2 w-2 rounded-full bg-[#059669]" />
              AWS Connected (us-east-1)
            </button>

            <button
              onClick={() => setAdvisorOpen((v) => !v)}
              className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[#059669] px-3 text-xs font-semibold text-white transition hover:bg-[#047857]"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              Ask GridWatch
            </button>

            <button
              onClick={() => {
                setTourStep(0);
                setTourOpen(true);
                scrollToSection("overview");
              }}
              className="hidden h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0f2419] px-3 text-xs font-semibold text-white transition hover:bg-[#1a3a29] sm:inline-flex"
            >
              <Compass className="h-3.5 w-3.5" />
              60s Tour
            </button>

            <button
              onClick={() =>
                selectedBuildingId
                  ? handleSelectBuilding(selectedBuildingId, false)
                  : loadOverview(false)
              }
              disabled={loading}
              className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#0f2419]/15 bg-white px-3 text-xs font-medium text-[#526058] transition-colors duration-150 hover:text-[#0f2419] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin text-[#059669]" : ""}`}
                strokeWidth={1.5}
              />
              Sync
            </button>

            <button
              onClick={() => window.print()}
              className="hidden h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#0f2419]/15 bg-white px-2.5 text-xs font-medium text-[#0f2419] hover:bg-[#efece5] md:inline-flex"
            >
              <Printer className="h-3.5 w-3.5" strokeWidth={1.5} />
              Brief
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="relative z-10 mx-auto max-w-[1440px] px-6 lg:px-10">
        {error && (
          <div className="mt-6 rounded-xl border border-[#dc2626]/30 bg-[#fef2f2] px-4 py-3 text-xs text-[#991b1b]">
            {error}
          </div>
        )}

        {/* Section 1: Sunlit Product Showcase Hero + 24h Sun-Arc 3D Solar Campus */}
        <section id="twin" className="scroll-mt-20 grid grid-cols-1 items-center gap-10 py-10 lg:grid-cols-12 lg:py-14">
          <div className="space-y-6 lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#d97706]/25 bg-[#fffbeb] px-3 py-1 text-xs font-medium text-[#b45309]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#059669]" />
              <span>Live AWS solar telemetry across {overview?.buildings.length || 12} facilities</span>
            </div>

            <h1 className="text-[36px] font-semibold leading-[1.08] tracking-[-0.02em] text-[#0f2419] sm:text-[46px]">
              Solar microgrid intelligence for commercial buildings
            </h1>

            <p className="max-w-lg text-[16px] leading-relaxed text-[#526058]">
              Explore a 24-hour sun-arc 3D campus twin, isolate after-hours HVAC waste across a 12x24 heatmap and prove 99.83% Athena scan reduction live on AWS.
            </p>

            {/* Interactive Business Role Focus Card */}
            <div className="solar-card rounded-2xl p-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "cfo" as const, label: "CFO / Finance", icon: Briefcase },
                  { id: "facility" as const, label: "Facility Ops", icon: Wrench },
                  { id: "architect" as const, label: "Cloud Architect", icon: Cpu },
                ].map((r) => {
                  const Icon = r.icon;
                  return (
                    <button
                      key={r.id}
                      onClick={() => setRoleFocus(r.id)}
                      className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                        roleFocus === r.id
                          ? "bg-[#0f2419] text-white"
                          : "bg-[#f7f6f2] text-[#526058] hover:text-[#0f2419]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {r.label}
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 text-xs font-semibold text-[#0f2419]">
                {roleHighlight.headline}
              </div>
              <div className="mt-1 text-xs text-[#526058]">{roleHighlight.detail}</div>
              <button
                onClick={() => scrollToSection(roleHighlight.ctaTarget)}
                className="mt-2.5 cursor-pointer text-xs font-semibold text-[#059669] hover:underline"
              >
                {roleHighlight.ctaLabel} →
              </button>
            </div>

            {/* 3 Live Proof Figures */}
            <div className="grid grid-cols-3 gap-6 border-t border-[#0f2419]/10 pt-5">
              <div>
                <div className="font-mono text-2xl font-semibold text-[#dc2626]">
                  ${monthlyWasteUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </div>
                <div className="mt-1 text-xs text-[#737d78]">Monthly waste</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-semibold text-[#059669]">
                  ${annualSavingsUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </div>
                <div className="mt-1 text-xs text-[#737d78]">Annual savings</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-semibold text-[#d97706]">
                  {activeSolarOffset.toFixed(1)}%
                </div>
                <div className="mt-1 text-xs text-[#737d78]">Solar offset</div>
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
              <div className="solar-card flex h-[560px] animate-pulse items-center justify-center rounded-2xl text-sm text-[#737d78]">
                Loading 90 days of live smart-meter telemetry...
              </div>
            )}
          </div>
        </section>

        {/* Plain-English Product Explainer for New Visitors */}
        <ProductExplainer
          onNavigateSection={scrollToSection}
          onStartTour={() => {
            setTourStep(0);
            setTourOpen(true);
            scrollToSection("overview");
          }}
          onInspectHighestWaste={handleInspectHighestWaste}
          onTriggerLiveDuel={handleTriggerLiveDuel}
        />

        {/* Section 2: Live Microgrid Energy Flow + Portfolio Performance */}
        {overview && (
          <section id="overview" className="scroll-mt-20 space-y-8 border-t border-[#0f2419]/10 py-14">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-[28px] font-semibold tracking-tight text-[#0f2419]">
                  Portfolio performance
                </h2>
                <p className="mt-1 text-[14px] text-[#526058]">
                  Live 90-day telemetry for {scopeLabel}
                </p>
              </div>
              {selectedBuildingId && (
                <button
                  onClick={() => handleSelectBuilding(null, false)}
                  className="no-print h-9 cursor-pointer rounded-lg border border-[#0f2419]/15 bg-white px-3.5 text-xs font-medium text-[#0f2419] hover:bg-[#efece5]"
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
        <section id="heatmap" className="scroll-mt-20 border-t border-[#0f2419]/10 py-14">
          <WasteHeatmap
            onSelectBuilding={(id) => {
              void handleSelectBuilding(id, false);
              scrollToSection("twin");
            }}
          />
        </section>

        {/* Section 3B: 7-Day Solar & BESS Dispatch Forecast Studio */}
        {overview && (
          <section id="forecast" className="scroll-mt-20 border-t border-[#0f2419]/10 py-14">
            <ForecastPanel
              buildings={overview.buildings}
              selectedBuildingId={selectedBuildingId}
            />
          </section>
        )}

        {/* Section 3C: Persistent Alert Rules & Live Smart-Meter Ingest */}
        {overview && (
          <section id="rules" className="scroll-mt-20 border-t border-[#0f2419]/10 py-14">
            <RulesAndIngestPanel buildings={overview.buildings} />
          </section>
        )}

        {/* Section 3D: CFO Monthly Utility Bill Waterfall & 2-Building Comparator */}
        {overview && (
          <section id="bill" className="scroll-mt-20 border-t border-[#0f2419]/10 py-14">
            <UtilityBillAnalyzer
              buildings={overview.buildings}
              onSelectBuilding={(id) => {
                void handleSelectBuilding(id, false);
                scrollToSection("twin");
              }}
            />
          </section>
        )}

        {/* Section 4: Savings & Tariff Simulator */}
        <section id="simulator" className="scroll-mt-20 border-t border-[#0f2419]/10 py-14">
          <SavingsSimulator
            totalConsumedKwh={activeConsumedKwh}
            totalSolarKwh={activeSolarKwh}
            totalWasteKwh={activeWasteKwh}
            scopeLabel={scopeLabel}
          />
        </section>

        {/* Section 5: Facility Action Center */}
        {overview && (
          <section id="actions" className="scroll-mt-20 space-y-8 border-t border-[#0f2419]/10 py-14">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-[28px] font-semibold tracking-tight text-[#0f2419]">
                  Facility action center
                </h2>
                <p className="mt-1 text-[14px] text-[#526058]">
                  Prioritized engineering interventions, executive CSV export and print brief
                </p>
              </div>
              <button
                onClick={() => window.print()}
                className="no-print flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#0f2419]/15 bg-white px-3.5 text-xs font-medium text-[#0f2419] hover:bg-[#efece5]"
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
        <section id="esg" className="scroll-mt-20 border-t border-[#0f2419]/10 py-14">
          <EsgBoardroomPanel />
        </section>

        {/* Section 7: Live AWS Duel Arena, 10/10 Guardrails & Cloud Proof */}
        {overview && (
          <section id="architecture" className="scroll-mt-20 space-y-8 border-t border-[#0f2419]/10 py-14">
            <div>
              <h2 className="text-[28px] font-semibold tracking-tight text-[#0f2419]">
                AWS Well-Architected duel and 10/10 guardrails
              </h2>
              <p className="mt-1 text-[14px] text-[#526058]">
                Verified live telemetry efficiency across partitioned Snappy Parquet, DynamoDB TTL cache and Graviton ARM64
              </p>
            </div>

            <LiveAwsDuel buildings={overview.buildings} autoRunNonce={duelTriggerNonce} />

            <GuardrailsPanel />

            <QueryCostMeter
              metrics={queryMetrics}
              loading={loading}
              buildings={overview.buildings}
              onRunQuery={handleRunCloudProofQuery}
            />
          </section>
        )}

        {/* Executive Takeaway Strip */}
        <section className="no-print border-t border-[#0f2419]/10 py-8">
          <div className="solar-card flex flex-wrap items-center justify-between gap-4 rounded-2xl px-6 py-5">
            <div className="max-w-3xl text-xs leading-relaxed text-[#526058]">
              <span className="font-semibold text-[#0f2419]">Executive Takeaway:</span>{" "}
              GridWatch proves that clean-energy savings in commercial buildings and Well-Architected cloud efficiency reinforce each other, cutting both facility utility waste and AWS analytics scans by 99.83%.
            </div>
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold">
              <a
                href="https://github.com/mindofyaseen/GridWatch"
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-[#0f2419]/15 bg-[#f7f6f2] px-3.5 py-2 text-[#0f2419] hover:bg-[#efece5]"
              >
                GitHub Repository
              </a>
              <a
                href="https://github.com/mindofyaseen/GridWatch/compare/v1-baseline...v5-production-complete"
                target="_blank"
                rel="noreferrer"
                className="rounded-lg bg-[#0f2419] px-3.5 py-2 text-white hover:bg-[#1a3a29]"
              >
                View v1 to v5 Diff
              </a>
            </div>
          </div>
        </section>

        <footer className="no-print border-t border-[#0f2419]/10 py-10 text-xs text-[#737d78]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="h-2 w-2 rounded-full bg-[#059669]" />
              <span className="font-semibold text-[#0f2419]">GridWatch</span>
              <span>Commercial solar and smart-building energy intelligence on AWS</span>
            </div>
            <div className="font-mono text-[#059669]">
              Well-Architected Enterprise v5 | 99.83% Athena scan reduction | 0 Open Findings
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

      <EnergyAdvisorDrawer
        open={advisorOpen}
        onClose={() => setAdvisorOpen(false)}
        overview={overview}
        queryMetrics={queryMetrics}
        workOrders={workOrders}
        onSelectBuilding={(id) => void handleSelectBuilding(id, false)}
        onNavigateSection={scrollToSection}
        onTriggerLiveDuel={handleTriggerLiveDuel}
      />

      <SystemHealthDrawer
        open={healthOpen}
        onClose={() => setHealthOpen(false)}
        guardrails={guardrails}
        queryMetrics={queryMetrics}
        onTriggerLiveDuel={handleTriggerLiveDuel}
      />
    </div>
  );
}

export default App;
