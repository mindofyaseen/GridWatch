import React, { useMemo, useState } from "react";
import { ArrowUpDown, Search } from "lucide-react";
import { BuildingSummary } from "../types";

interface ExecutiveOverviewProps {
  buildings: BuildingSummary[];
  totalWasteUsd: number;
  solarOffsetPct: number;
  totalAnomalies: number;
  selectedBuildingId: string | null;
  onSelectBuilding: (id: string) => void;
  onNavigateTab: (tab: string) => void;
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
    <div className="space-y-6">
      {/* 4 Compact Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="solar-card rounded-2xl p-5">
          <div className="text-[13px] text-slate-300">Monthly energy waste</div>
          <div className="mt-2 font-mono text-[28px] font-semibold leading-none text-white">
            ${monthlyWasteUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </div>
          <div className="mt-3 text-xs text-slate-400">
            ${totalWasteUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })} across 90 days
          </div>
        </div>

        <div className="solar-card rounded-2xl p-5">
          <div className="text-[13px] text-slate-300">Annual savings potential</div>
          <div className="mt-2 font-mono text-[28px] font-semibold leading-none text-[#10B981]">
            ${annualizedSavingsUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </div>
          <div className="mt-3 text-xs text-slate-400">
            At 72% target waste recovery
          </div>
        </div>

        <div className="solar-card rounded-2xl p-5">
          <div className="text-[13px] text-slate-300">Solar microgrid offset</div>
          <div className="mt-2 font-mono text-[28px] font-semibold leading-none text-[#F59E0B]">
            {solarOffsetPct.toFixed(1)}%
          </div>
          <div className="mt-3 text-xs text-slate-400">
            Across {buildings.length} commercial facilities
          </div>
        </div>

        <div className="solar-card rounded-2xl p-5">
          <div className="text-[13px] text-slate-300">Active alerts</div>
          <div className="mt-2 font-mono text-[28px] font-semibold leading-none text-white">
            {totalAnomalies.toLocaleString()}
          </div>
          <div className="mt-3 text-xs text-[#EF4444]">
            {criticalCount} facilities in critical state
          </div>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={() => {
            if (highestWasteBuilding) {
              onSelectBuilding(highestWasteBuilding.building_id);
              onNavigateTab("twin");
            }
          }}
          className="h-9 cursor-pointer rounded-lg bg-[#10B981] text-[#04140D] px-4 text-[13px] font-medium text-white transition-colors duration-150 hover:bg-[#34D399]"
        >
          Inspect highest-waste building
        </button>

        <button
          onClick={() => onNavigateTab("simulator")}
          className="h-9 cursor-pointer rounded-lg border border-slate-700 bg-[#111827] px-4 text-[13px] font-medium text-white transition-colors duration-150 hover:bg-slate-800"
        >
          Open ROI simulator
        </button>

        <button
          onClick={() => onNavigateTab("architecture")}
          className="h-9 cursor-pointer px-2 text-[13px] font-medium text-slate-300 transition-colors duration-150 hover:text-white"
        >
          Run live cloud proof
        </button>
      </div>

      {/* 12-Building Performance Table */}
      <div className="solar-card rounded-2xl p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              Portfolio performance
            </h2>
            <p className="mt-0.5 text-[13px] text-slate-300">
              Select any facility to filter charts and inspect live solar telemetry
            </p>
          </div>
          <div className="relative w-full sm:w-60">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" strokeWidth={1.5} />
            <input
              type="text"
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              placeholder="Search"
              className="h-9 w-full rounded-lg border border-slate-700 bg-[#0B1120] pl-9 pr-3 text-[13px] text-white placeholder-[#737d78] focus:border-[#059669] focus:bg-[#111827] focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-slate-800 text-xs font-medium text-slate-400">
                <th className="py-2.5 pr-3">
                  <button
                    onClick={() => handleSort("building_name")}
                    className="flex cursor-pointer items-center gap-1.5 hover:text-white"
                  >
                    Facility <ArrowUpDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                </th>
                <th className="py-2.5 px-3">Sector</th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    onClick={() => handleSort("waste_cost_usd")}
                    className="ml-auto flex cursor-pointer items-center gap-1.5 hover:text-white"
                  >
                    Monthly waste <ArrowUpDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    onClick={() => handleSort("waste_kwh")}
                    className="ml-auto flex cursor-pointer items-center gap-1.5 hover:text-white"
                  >
                    90-day waste <ArrowUpDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    onClick={() => handleSort("solar_offset_pct")}
                    className="ml-auto flex cursor-pointer items-center gap-1.5 hover:text-white"
                  >
                    Solar offset <ArrowUpDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                </th>
                <th className="py-2.5 pl-3 text-right">
                  <button
                    onClick={() => handleSort("anomaly_count")}
                    className="ml-auto flex cursor-pointer items-center gap-1.5 hover:text-white"
                  >
                    Alerts <ArrowUpDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0f2419]/[0.06]">
              {filteredAndSorted.map((b) => {
                const isSel = selectedBuildingId === b.building_id;
                const dotColor =
                  b.status === "critical"
                    ? "bg-[#dc2626]"
                    : b.status === "drift"
                    ? "bg-[#d97706]"
                    : "bg-[#059669]";

                return (
                  <tr
                    key={b.building_id}
                    onClick={() => onSelectBuilding(b.building_id)}
                    className={`h-11 cursor-pointer transition-colors duration-150 ${
                      isSel ? "bg-[#10B981]/15" : "hover:bg-[#0B1120]"
                    }`}
                  >
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2.5">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${dotColor}`} />
                        <span className="font-medium text-white">{b.building_name}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">
                      {b.building_type}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-medium text-[#EF4444]">
                      ${(b.waste_cost_usd / 3.0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-300">
                      {b.waste_kwh.toLocaleString(undefined, { maximumFractionDigits: 0 })} kWh
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-medium text-[#10B981]">
                      {b.solar_offset_pct}%
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono text-slate-300">
                      {b.anomaly_count.toLocaleString()}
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
