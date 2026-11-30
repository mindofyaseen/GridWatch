import React, { useMemo, useState } from "react";
import { CheckCircle2, Download, Filter, Wrench } from "lucide-react";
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
    <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-white">
            Facility Action Queue
          </h3>
          <p className="text-xs text-slate-400">
            Track engineering remediation workflows and export executive CSV reports
          </p>
        </div>

        <button
          onClick={exportCsv}
          className="flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/25"
        >
          <Download className="h-3.5 w-3.5" />
          Export Executive CSV Report
        </button>
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs">
        <div className="flex items-center gap-1.5 text-slate-400">
          <Filter className="h-3.5 w-3.5" />
          <span>Severity:</span>
        </div>
        {["All", "Critical", "Warning", "Optimal"].map((sev) => (
          <button
            key={sev}
            onClick={() => setSeverityFilter(sev)}
            className={`rounded px-2.5 py-1 font-medium transition ${
              severityFilter === sev
                ? "bg-cyan-500/20 text-cyan-200 border border-cyan-500/40"
                : "bg-slate-900 text-slate-400 hover:text-slate-200"
            }`}
          >
            {sev}
          </button>
        ))}

        <span className="mx-1 text-slate-700">|</span>

        <span className="text-slate-400">Category:</span>
        {["All", "HVAC", "Solar", "Chiller", "Peak Tariff"].map((cat) => (
          <button
            key={cat}
            onClick={() => setCategoryFilter(cat)}
            className={`rounded px-2.5 py-1 font-medium transition ${
              categoryFilter === cat
                ? "bg-emerald-500/20 text-emerald-200 border border-emerald-500/40"
                : "bg-slate-900 text-slate-400 hover:text-slate-200"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Action List */}
      <div className="max-h-[460px] space-y-2.5 overflow-y-auto pr-1">
        {filtered.length === 0 ? (
          <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-6 text-center text-xs text-slate-400">
            No anomalies match the selected severity and category filters.
          </div>
        ) : (
          filtered.map((item, idx) => {
            const k = getKey(item);
            const wfStatus = actionStatuses[k] || "Open";
            const isCritical = item.severity === "critical";

            return (
              <div
                key={`${k}-${idx}`}
                className="rounded-lg border border-slate-800 bg-slate-950/60 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                        isCritical
                          ? "border-rose-500/30 bg-rose-500/20 text-rose-300"
                          : "border-amber-500/30 bg-amber-500/20 text-amber-300"
                      }`}
                    >
                      {item.severity}
                    </span>
                    <button
                      onClick={() => onSelectBuilding(item.building_id)}
                      className="text-sm font-semibold text-white hover:text-cyan-300"
                    >
                      {item.title}
                    </button>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                      {item.system}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-rose-300">
                      ${item.waste_cost_usd.toLocaleString()} lost
                    </span>
                    <select
                      value={wfStatus}
                      onChange={(e) => onUpdateStatus(k, e.target.value as ActionStatus)}
                      className={`rounded border px-2 py-1 text-[11px] font-medium focus:outline-none ${
                        wfStatus === "Resolved"
                          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                          : wfStatus === "In Progress"
                          ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                          : "border-slate-700 bg-slate-900 text-slate-200"
                      }`}
                    >
                      <option value="Open">Open</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Resolved">Resolved</option>
                    </select>
                  </div>
                </div>

                <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-400">
                  <span className="font-mono text-slate-300">
                    {item.building_name || item.building_id}
                  </span>
                  <span>|</span>
                  <span>{item.occurrences.toLocaleString()} intervals flagged</span>
                  {wfStatus === "Resolved" && (
                    <span className="flex items-center gap-1 text-emerald-400">
                      <CheckCircle2 className="h-3 w-3" /> Verified
                    </span>
                  )}
                </div>

                <div className="mt-2 flex items-start gap-2 rounded bg-slate-900/90 p-2 text-xs text-slate-300">
                  <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
                  <span>{item.recommendation}</span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
