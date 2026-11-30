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
    <div className="space-y-6">
      {/* 4 Compact Stat Cards (numbers, label, comparison only) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-white/[0.08] bg-[#19191b] p-5">
          <div className="text-[13px] text-[#a1a1a6]">Monthly energy waste</div>
          <div className="mt-2 font-mono text-[28px] font-medium leading-none text-[#ededed]">
            ${monthlyWasteUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </div>
          <div className="mt-3 text-xs text-[#85858b]">
            ${totalWasteUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })} across 90 days
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#19191b] p-5">
          <div className="text-[13px] text-[#a1a1a6]">Annual savings potential</div>
          <div className="mt-2 font-mono text-[28px] font-medium leading-none text-[#4cc38a]">
            ${annualizedSavingsUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </div>
          <div className="mt-3 text-xs text-[#85858b]">
            At 72% target waste recovery
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#19191b] p-5">
          <div className="text-[13px] text-[#a1a1a6]">Solar microgrid offset</div>
          <div className="mt-2 font-mono text-[28px] font-medium leading-none text-[#ededed]">
            {solarOffsetPct.toFixed(1)}%
          </div>
          <div className="mt-3 text-xs text-[#85858b]">
            Across {buildings.length} commercial facilities
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#19191b] p-5">
          <div className="text-[13px] text-[#a1a1a6]">Active alerts</div>
          <div className="mt-2 font-mono text-[28px] font-medium leading-none text-[#ededed]">
            {totalAnomalies.toLocaleString()}
          </div>
          <div className="mt-3 text-xs text-[#e5484d]">
            {criticalCount} facilities in critical state
          </div>
        </div>
      </div>

      {/* Quiet Action Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={() => {
            if (highestWasteBuilding) {
              onSelectBuilding(highestWasteBuilding.building_id);
              onNavigateTab("twin");
            }
          }}
          className="h-9 cursor-pointer rounded-lg bg-[#ededed] px-4 text-[13px] font-medium text-[#141415] transition-colors duration-150 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ededed]"
        >
          Inspect highest-waste building
        </button>

        <button
          onClick={() => onNavigateTab("simulator")}
          className="h-9 cursor-pointer rounded-lg border border-white/[0.08] bg-[#232325] px-4 text-[13px] font-medium text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors duration-150 hover:bg-[#2a2a2d]"
        >
          Open ROI simulator
        </button>

        <button
          onClick={() => onNavigateTab("actions")}
          className="h-9 cursor-pointer px-2 text-[13px] font-medium text-[#a1a1a6] transition-colors duration-150 hover:text-[#ededed]"
        >
          Run live cloud proof
        </button>
      </div>

      {/* 12-Building Performance Table */}
      <div className="rounded-xl border border-white/[0.08] bg-[#19191b] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-medium text-[#ededed]">
              Portfolio performance
            </h2>
            <p className="mt-0.5 text-[13px] text-[#85858b]">
              Select a facility to inspect equipment telemetry
            </p>
          </div>
          <div className="relative w-full sm:w-60">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#85858b]" strokeWidth={1.5} />
            <input
              type="text"
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              placeholder="Search"
              className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#141415] pl-9 pr-3 text-[13px] text-[#ededed] placeholder-[#85858b] focus:border-white/25 focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-white/[0.08] text-xs font-normal text-[#85858b]">
                <th className="py-2.5 pr-3 font-normal">
                  <button
                    onClick={() => handleSort("building_name")}
                    className="flex cursor-pointer items-center gap-1.5 hover:text-[#ededed]"
                  >
                    Facility <ArrowUpDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-normal">Sector</th>
                <th className="py-2.5 px-3 text-right font-normal">
                  <button
                    onClick={() => handleSort("waste_cost_usd")}
                    className="ml-auto flex cursor-pointer items-center gap-1.5 hover:text-[#ededed]"
                  >
                    Monthly waste <ArrowUpDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right font-normal">
                  <button
                    onClick={() => handleSort("waste_kwh")}
                    className="ml-auto flex cursor-pointer items-center gap-1.5 hover:text-[#ededed]"
                  >
                    90-day waste <ArrowUpDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right font-normal">
                  <button
                    onClick={() => handleSort("solar_offset_pct")}
                    className="ml-auto flex cursor-pointer items-center gap-1.5 hover:text-[#ededed]"
                  >
                    Solar offset <ArrowUpDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                </th>
                <th className="py-2.5 pl-3 text-right font-normal">
                  <button
                    onClick={() => handleSort("anomaly_count")}
                    className="ml-auto flex cursor-pointer items-center gap-1.5 hover:text-[#ededed]"
                  >
                    Alerts <ArrowUpDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filteredAndSorted.map((b) => {
                const isSel = selectedBuildingId === b.building_id;
                const dotColor =
                  b.status === "critical"
                    ? "bg-[#e5484d]"
                    : b.status === "drift"
                    ? "bg-[#e5a93c]"
                    : "bg-[#4cc38a]";

                return (
                  <tr
                    key={b.building_id}
                    onClick={() => onSelectBuilding(b.building_id)}
                    className={`h-11 cursor-pointer transition-colors duration-150 ${
                      isSel ? "bg-[#232325]" : "hover:bg-[#232325]/60"
                    }`}
                  >
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2.5">
                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotColor}`} />
                        <span className="font-medium text-[#ededed]">{b.building_name}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[#a1a1a6]">
                      {b.building_type}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#ededed]">
                      ${(b.waste_cost_usd / 3.0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#a1a1a6]">
                      {b.waste_kwh.toLocaleString(undefined, { maximumFractionDigits: 0 })} kWh
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#4cc38a]">
                      {b.solar_offset_pct}%
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono text-[#a1a1a6]">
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
