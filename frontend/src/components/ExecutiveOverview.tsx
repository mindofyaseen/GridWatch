import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpDown,
  Calculator,
  DollarSign,
  Flame,
  Search,
  Sparkles,
  Sun,
  Zap,
} from "lucide-react";
import { BuildingSummary } from "../types";

interface ExecutiveOverviewProps {
  buildings: BuildingSummary[];
  totalWasteUsd: number;
  solarOffsetPct: number;
  totalAnomalies: number;
  selectedBuildingId: string | null;
  onSelectBuilding: (id: string) => void;
  onNavigateTab: (tab: "overview" | "twin" | "simulator" | "actions") => void;
}

type SortKey = "waste_cost_usd" | "waste_kwh" | "solar_offset_pct" | "anomaly_count" | "building_name";

export const ExecutiveOverview: React.FC<ExecutiveOverviewProps> = ({
  buildings,
  totalWasteUsd,
  solarOffsetPct,
  totalAnomalies,
  selectedBuildingId,
  onSelectBuilding,
  onNavigateTab,
}) => {
  const [tableSearch, setTableSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("waste_cost_usd");
  const [sortAsc, setSortAsc] = useState(false);

  const monthlyWasteUsd = totalWasteUsd / 3.0;
  const annualizedSavingsUsd = monthlyWasteUsd * 12.0 * 0.72;
  const criticalCount = buildings.filter((b) => b.status === "critical").length;

  const highestWasteBuilding = useMemo(() => {
    if (buildings.length === 0) return null;
    return [...buildings].sort((a, b) => b.waste_cost_usd - a.waste_cost_usd)[0];
  }, [buildings]);

  const filteredAndSorted = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    const list = buildings.filter(
      (b) =>
        !q ||
        b.building_name.toLowerCase().includes(q) ||
        b.building_type.toLowerCase().includes(q) ||
        b.region_zone.toLowerCase().includes(q) ||
        b.building_id.toLowerCase().includes(q)
    );
    list.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === "string" && typeof bv === "string") {
        return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return sortAsc ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });
    return list;
  }, [buildings, tableSearch, sortKey, sortAsc]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Executive Financial KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Monthly Energy Waste
            </span>
            <div className="rounded-lg border border-rose-500/20 bg-rose-500/10 p-2 text-rose-400">
              <DollarSign className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-white">
            ${monthlyWasteUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo
          </div>
          <div className="mt-1 text-xs text-slate-400">
            ${totalWasteUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })} across 90 days
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Annualized Savings Potential
            </span>
            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-2 text-emerald-400">
              <Sparkles className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-emerald-400">
            ${annualizedSavingsUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}/yr
          </div>
          <div className="mt-1 text-xs text-slate-400">
            At 72% target waste recovery rate
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Portfolio Solar Offset
            </span>
            <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/10 p-2 text-cyan-400">
              <Sun className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-white">
            {solarOffsetPct.toFixed(1)}%
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Clean rooftop microgrid generation share
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Active High-Impact Alerts
            </span>
            <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 p-2 text-amber-400">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-white">
            {totalAnomalies.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {criticalCount} buildings in critical waste state
          </div>
        </div>
      </div>

      {/* 3 One-Click Quick Action Buttons */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <button
          onClick={() => {
            if (highestWasteBuilding) {
              onSelectBuilding(highestWasteBuilding.building_id);
              onNavigateTab("twin");
            }
          }}
          className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-left transition hover:border-rose-400 hover:bg-rose-500/15"
        >
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-rose-300">
              Inspect Highest-Waste Building
            </div>
            <div className="mt-0.5 text-sm font-medium text-white">
              {highestWasteBuilding
                ? `${highestWasteBuilding.building_name} ($${(highestWasteBuilding.waste_cost_usd / 3).toFixed(0)}/mo)`
                : "Loading portfolio..."}
            </div>
          </div>
          <Flame className="h-5 w-5 shrink-0 text-rose-400" />
        </button>

        <button
          onClick={() => onNavigateTab("simulator")}
          className="flex items-center justify-between rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 text-left transition hover:border-cyan-400 hover:bg-cyan-500/15"
        >
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
              Open ROI Simulator
            </div>
            <div className="mt-0.5 text-sm font-medium text-white">
              Model tariff, HVAC cutoff and chiller savings
            </div>
          </div>
          <Calculator className="h-5 w-5 shrink-0 text-cyan-400" />
        </button>

        <button
          onClick={() => onNavigateTab("actions")}
          className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-left transition hover:border-emerald-400 hover:bg-emerald-500/15"
        >
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              Run Live Cold vs Warm Cloud Proof
            </div>
            <div className="mt-0.5 text-sm font-medium text-white">
              Test 99.83% Parquet scan savings live
            </div>
          </div>
          <Zap className="h-5 w-5 shrink-0 text-emerald-400" />
        </button>
      </div>

      {/* Sortable & Searchable 12-Building Performance Table */}
      <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              12-Building Portfolio Financial & Energy Performance
            </h3>
            <p className="text-xs text-slate-400">
              Click any building row to query live AWS telemetry and filter charts
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              placeholder="Filter buildings, type or zone..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-3">
                  <button
                    onClick={() => handleSort("building_name")}
                    className="flex items-center gap-1 hover:text-white"
                  >
                    Building <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3">Type & Zone</th>
                <th className="py-2.5 px-3">
                  <button
                    onClick={() => handleSort("waste_cost_usd")}
                    className="flex items-center gap-1 hover:text-white"
                  >
                    Monthly Waste <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3">
                  <button
                    onClick={() => handleSort("waste_kwh")}
                    className="flex items-center gap-1 hover:text-white"
                  >
                    90d Waste kWh <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3">
                  <button
                    onClick={() => handleSort("solar_offset_pct")}
                    className="flex items-center gap-1 hover:text-white"
                  >
                    Solar Offset <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3">
                  <button
                    onClick={() => handleSort("anomaly_count")}
                    className="flex items-center gap-1 hover:text-white"
                  >
                    Alerts <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 pl-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredAndSorted.map((b) => {
                const isSel = selectedBuildingId === b.building_id;
                const badgeClass =
                  b.status === "critical"
                    ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                    : b.status === "drift"
                    ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                    : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300";

                return (
                  <tr
                    key={b.building_id}
                    onClick={() => onSelectBuilding(b.building_id)}
                    className={`cursor-pointer transition ${
                      isSel ? "bg-cyan-950/40" : "hover:bg-slate-900/70"
                    }`}
                  >
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-slate-100">{b.building_name}</div>
                      <div className="font-mono text-[10px] text-slate-400">{b.building_id}</div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">
                      <div>{b.building_type}</div>
                      <div className="text-[11px] text-slate-500">{b.region_zone}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-rose-300">
                      ${(b.waste_cost_usd / 3.0).toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-200">
                      {b.waste_kwh.toLocaleString()} kWh
                    </td>
                    <td className="py-2.5 px-3 font-mono text-emerald-400">
                      {b.solar_offset_pct}%
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-300">
                      {b.anomaly_count.toLocaleString()}
                    </td>
                    <td className="py-2.5 pl-3">
                      <span
                        className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${badgeClass}`}
                      >
                        {b.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
