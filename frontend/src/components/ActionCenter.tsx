import React, { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { AnomalyAlert, BuildingSummary } from "../types";

export type ActionStatus = "Open" | "In Progress" | "Resolved";

interface ActionCenterProps {
  anomalies: AnomalyAlert[];
  buildings: BuildingSummary[];
  actionStatuses: Record<string, ActionStatus>;
  onUpdateStatus: (key: string, status: ActionStatus) => void;
  onSelectBuilding: (id: string) => void;
}

export const ActionCenter: React.FC<ActionCenterProps> = ({
  anomalies,
  buildings,
  actionStatuses,
  onUpdateStatus,
  onSelectBuilding,
}) => {
  const [severityFilter, setSeverityFilter] = useState<string>("All");
  const [categoryFilter, setCategoryFilter] = useState<string>("All");

  const getKey = (a: AnomalyAlert) => `${a.building_id}::${a.anomaly_type}`;

  const filtered = useMemo(() => {
    return anomalies.filter((a) => {
      const sevMatch =
        severityFilter === "All" ||
        a.severity.toLowerCase() === severityFilter.toLowerCase();
      const sysLower = a.system.toLowerCase();
      const catMatch =
        categoryFilter === "All" ||
        (categoryFilter === "Peak Tariff"
          ? sysLower.includes("peak") || sysLower.includes("ev")
          : sysLower.includes(categoryFilter.toLowerCase()));
      return sevMatch && catMatch;
    });
  }, [anomalies, severityFilter, categoryFilter]);

  const exportCsv = () => {
    const headers = [
      "RecordType",
      "BuildingID",
      "BuildingName",
      "CategoryOrType",
      "SeverityOrStatus",
      "WasteKWh",
      "WasteCostUSD",
      "WorkflowStatus",
      "Recommendation",
    ];
    const rows: string[][] = [];

    for (const b of buildings) {
      rows.push([
        "BuildingMetric",
        b.building_id,
        b.building_name,
        b.building_type,
        b.status,
        String(b.waste_kwh),
        String(b.waste_cost_usd),
        "Active",
        `${b.solar_offset_pct}% solar offset`,
      ]);
    }

    for (const a of filtered) {
      const st = actionStatuses[getKey(a)] || "Open";
      rows.push([
        "FacilityAction",
        a.building_id,
        a.building_name || a.building_id,
        a.system,
        a.severity,
        String(a.waste_kwh),
        String(a.waste_cost_usd),
        st,
        a.recommendation,
      ]);
    }

    const csvText = [headers, ...rows]
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "gridwatch-executive-report.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="solar-card rounded-2xl p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#0f2419]">
            Facility action queue
          </h3>
          <p className="mt-0.5 text-[13px] text-[#526058]">
            Track engineering remediation status and export executive CSV reports
          </p>
        </div>

        <button
          onClick={exportCsv}
          className="flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-[#0f2419] text-white px-3.5 text-xs font-medium text-[#0f2419] transition-colors duration-150 hover:bg-[#1a3a29]"
        >
          <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
          Export CSV report
        </button>
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-[#0f2419]/10 pb-3 text-xs">
        <span className="text-[#737d78]">Severity</span>
        {["All", "Critical", "Warning", "Optimal"].map((sev) => (
          <button
            key={sev}
            onClick={() => setSeverityFilter(sev)}
            className={`h-7 cursor-pointer rounded-md px-2.5 font-medium transition-colors duration-150 ${
              severityFilter === sev
                ? "bg-[#0f2419] text-[#0f2419]"
                : "text-[#526058] hover:bg-[#f7f6f2] hover:text-[#0f2419]"
            }`}
          >
            {sev}
          </button>
        ))}

        <span className="mx-1 text-[#0f2419]/15">|</span>

        <span className="text-[#737d78]">Category</span>
        {["All", "HVAC", "Solar", "Chiller", "Peak Tariff"].map((cat) => (
          <button
            key={cat}
            onClick={() => setCategoryFilter(cat)}
            className={`h-7 cursor-pointer rounded-md px-2.5 font-medium transition-colors duration-150 ${
              categoryFilter === cat
                ? "bg-[#ecfdf5] text-[#059669]"
                : "text-[#526058] hover:bg-[#f7f6f2] hover:text-[#0f2419]"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Action List */}
      <div className="max-h-[460px] divide-y divide-[#0f2419]/[0.06] overflow-y-auto pr-1">
        {filtered.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#737d78]">
            No anomalies match the selected filters.
          </div>
        ) : (
          filtered.map((item, idx) => {
            const k = getKey(item);
            const wfStatus = actionStatuses[k] || "Open";
            const isCritical = item.severity === "critical";

            return (
              <div key={`${k}-${idx}`} className="py-3.5 first:pt-1 last:pb-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isCritical ? "bg-[#dc2626]" : "bg-[#d97706]"
                      }`}
                    />
                    <button
                      onClick={() => onSelectBuilding(item.building_id)}
                      className="cursor-pointer text-[14px] font-medium text-[#0f2419] hover:underline"
                    >
                      {item.title}
                    </button>
                    <span className="rounded bg-[#f7f6f2] px-2 py-0.5 font-mono text-[11px] text-[#526058]">
                      {item.system}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-medium text-[#dc2626]">
                      ${item.waste_cost_usd.toLocaleString()}
                    </span>
                    <select
                      value={wfStatus}
                      onChange={(e) => onUpdateStatus(k, e.target.value as ActionStatus)}
                      className="h-7 cursor-pointer rounded-md border border-[#0f2419]/15 bg-[#f7f6f2] px-2 text-xs text-[#0f2419] focus:outline-none"
                    >
                      <option value="Open">Open</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Resolved">Resolved</option>
                    </select>
                  </div>
                </div>

                <div className="mt-1 pl-4 text-xs text-[#526058]">
                  {item.building_name || item.building_id} | {item.occurrences.toLocaleString()} intervals | {item.recommendation}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
