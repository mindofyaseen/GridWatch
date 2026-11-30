import React, { useMemo, useState } from "react";
import {
  ArrowUpRight,
  ArrowUpDown,
  Calculator,
  Flame,
  Search,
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
  const criticalBuildings = buildings.filter((b) => b.status === "critical");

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
    <div className="space-y-6">
      {/* Asymmetric Executive Hero Split */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="glass-panel flex flex-col justify-between rounded-2xl p-6 lg:col-span-7">
          <div>
            <div className="text-sm font-medium text-slate-400">
              Estimated avoidable utility spend
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-4">
              <span className="font-mono text-4xl font-bold tracking-tight text-white sm:text-5xl">
                ${monthlyWasteUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </span>
              <span className="text-sm font-medium text-rose-400">
                per month across active scope
              </span>
            </div>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-300">
              Recovering 72% of detected HVAC, chiller and peak tariff waste unlocks{" "}
              <span className="font-mono font-semibold text-emerald-400">
                ${annualizedSavingsUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}/yr
              </span>{" "}
              in net operating savings.
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/[0.08] pt-5">
            <button
              onClick={() => {
                if (highestWasteBuilding) {
                  onSelectBuilding(highestWasteBuilding.building_id);
                  onNavigateTab("twin");
                }
              }}
              className="flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
            >
              <Flame className="h-4 w-4" />
              Inspect Highest-Waste Building
            </button>

            <button
              onClick={() => onNavigateTab("simulator")}
              className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-semibold text-slate-100 transition hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              <Calculator className="h-4 w-4 text-cyan-400" />
              Open ROI Simulator
            </button>

            <button
              onClick={() => onNavigateTab("actions")}
              className="flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-medium text-slate-300 transition hover:text-white"
            >
              <Zap className="h-3.5 w-3.5 text-emerald-400" />
              Run Live Cloud Proof
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Right: Portfolio Health Summary */}
        <div className="glass-panel flex flex-col justify-between rounded-2xl p-6 lg:col-span-5">
          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-slate-400">Solar microgrid offset</span>
                <span className="font-mono text-lg font-bold text-emerald-400">
                  {solarOffsetPct.toFixed(1)}%
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                  style={{ width: `${Math.min(100, solarOffsetPct)}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 border-t border-white/[0.08] pt-4">
              <div>
                <div className="text-xs text-slate-400">Active high-impact alerts</div>
                <div className="mt-1 font-mono text-2xl font-bold text-white">
                  {totalAnomalies.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Critical buildings</div>
                <div className="mt-1 font-mono text-2xl font-bold text-rose-400">
                  {criticalBuildings.length} of {buildings.length}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 border-t border-white/[0.08] pt-4">
            <div className="mb-2 text-xs font-medium text-slate-400">
              Top priority facilities
            </div>
            <div className="flex flex-wrap gap-2">
              {criticalBuildings.slice(0, 3).map((b) => (
                <button
                  key={b.building_id}
                  onClick={() => onSelectBuilding(b.building_id)}
                  className="cursor-pointer rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-200 transition hover:bg-rose-500/20"
                >
                  {b.building_name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 12-Building Performance Table */}
      <div className="glass-panel rounded-2xl p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              Building portfolio performance
            </h2>
            <p className="text-xs text-slate-400">
              Select any building to filter charts and inspect live equipment telemetry
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              placeholder="Search buildings or zones..."
              className="w-full rounded-xl border border-white/10 bg-[#090d16] py-2 pl-9 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-xs font-medium text-slate-400">
                <th className="py-3 pr-3">
                  <button
                    onClick={() => handleSort("building_name")}
                    className="flex cursor-pointer items-center gap-1 hover:text-white"
                  >
                    Building <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-3 px-3">Sector & grid zone</th>
                <th className="py-3 px-3">
                  <button
                    onClick={() => handleSort("waste_cost_usd")}
                    className="flex cursor-pointer items-center gap-1 hover:text-white"
                  >
                    Monthly waste <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-3 px-3">
                  <button
                    onClick={() => handleSort("waste_kwh")}
                    className="flex cursor-pointer items-center gap-1 hover:text-white"
                  >
                    90-day waste <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-3 px-3">
                  <button
                    onClick={() => handleSort("solar_offset_pct")}
                    className="flex cursor-pointer items-center gap-1 hover:text-white"
                  >
                    Solar offset <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-3 px-3">
                  <button
                    onClick={() => handleSort("anomaly_count")}
                    className="flex cursor-pointer items-center gap-1 hover:text-white"
                  >
                    Alerts <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-3 pl-3">Health</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {filteredAndSorted.map((b) => {
                const isSel = selectedBuildingId === b.building_id;
                const dotColor =
                  b.status === "critical"
                    ? "bg-rose-400"
                    : b.status === "drift"
                    ? "bg-amber-400"
                    : "bg-emerald-400";
                const statusLabel =
                  b.status === "critical"
                    ? "Critical"
                    : b.status === "drift"
                    ? "Drift"
                    : "Optimal";

                return (
                  <tr
                    key={b.building_id}
                    onClick={() => onSelectBuilding(b.building_id)}
                    className={`cursor-pointer transition ${
                      isSel ? "bg-emerald-500/10" : "hover:bg-white/[0.03]"
                    }`}
                  >
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-white">{b.building_name}</div>
                      <div className="font-mono text-[11px] text-slate-500">{b.building_id}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-300">
                      <div>{b.building_type}</div>
                      <div className="text-[11px] text-slate-500">{b.region_zone}</div>
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-rose-300">
                      ${(b.waste_cost_usd / 3.0).toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-200">
                      {b.waste_kwh.toLocaleString()} kWh
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${Math.min(100, b.solar_offset_pct)}%` }}
                          />
                        </div>
                        <span className="font-mono text-emerald-400">{b.solar_offset_pct}%</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-300">
                      {b.anomaly_count.toLocaleString()}
                    </td>
                    <td className="py-3 pl-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-200">
                        <span className={`h-2 w-2 rounded-full ${dotColor}`} />
                        {statusLabel}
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
