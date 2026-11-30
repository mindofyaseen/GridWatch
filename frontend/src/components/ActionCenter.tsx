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
    <div className="rounded-xl border border-white/[0.08] bg-[#19191b] p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-medium text-[#ededed]">
            Facility action queue
          </h3>
          <p className="mt-0.5 text-[13px] text-[#85858b]">
            Track engineering remediation status and export CSV reports
          </p>
        </div>

        <button
          onClick={exportCsv}
          className="flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-[#ededed] px-3.5 text-xs font-medium text-[#141415] transition-colors duration-150 hover:bg-white"
        >
          <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
          Export CSV report
        </button>
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-white/[0.08] pb-3 text-xs">
        <span className="text-[#85858b]">Severity</span>
        {["All", "Critical", "Warning", "Optimal"].map((sev) => (
          <button
            key={sev}
            onClick={() => setSeverityFilter(sev)}
            className={`h-7 cursor-pointer rounded-md px-2.5 font-medium transition-colors duration-150 ${
              severityFilter === sev
                ? "bg-[#232325] text-[#ededed]"
                : "text-[#85858b] hover:text-[#ededed]"
            }`}
          >
            {sev}
          </button>
        ))}

        <span className="mx-1 text-white/[0.12]">|</span>

        <span className="text-[#85858b]">Category</span>
        {["All", "HVAC", "Solar", "Chiller", "Peak Tariff"].map((cat) => (
          <button
            key={cat}
            onClick={() => setCategoryFilter(cat)}
            className={`h-7 cursor-pointer rounded-md px-2.5 font-medium transition-colors duration-150 ${
              categoryFilter === cat
                ? "bg-[#232325] text-[#ededed]"
                : "text-[#85858b] hover:text-[#ededed]"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Action List */}
      <div className="max-h-[460px] divide-y divide-white/[0.06] overflow-y-auto pr-1">
        {filtered.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#85858b]">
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
                      className={`h-1.5 w-1.5 rounded-full ${
                        isCritical ? "bg-[#e5484d]" : "bg-[#e5a93c]"
                      }`}
                    />
                    <button
                      onClick={() => onSelectBuilding(item.building_id)}
                      className="cursor-pointer text-[14px] font-medium text-[#ededed] hover:underline"
                    >
                      {item.title}
                    </button>
                    <span className="font-mono text-xs text-[#85858b]">{item.system}</span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-[#e5484d]">
                      ${item.waste_cost_usd.toLocaleString()}
                    </span>
                    <select
                      value={wfStatus}
                      onChange={(e) => onUpdateStatus(k, e.target.value as ActionStatus)}
                      className="h-7 cursor-pointer rounded-md border border-white/[0.08] bg-[#141415] px-2 text-xs text-[#ededed] focus:outline-none"
                    >
                      <option value="Open">Open</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Resolved">Resolved</option>
                    </select>
                  </div>
                </div>

                <div className="mt-1 pl-4 text-xs text-[#a1a1a6]">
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
