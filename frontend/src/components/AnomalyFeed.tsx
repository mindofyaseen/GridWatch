import React from "react";
import { Wrench } from "lucide-react";
import { AnomalyAlert } from "../types";

interface AnomalyFeedProps {
  anomalies: AnomalyAlert[];
  onSelectBuilding: (id: string) => void;
}

export const AnomalyFeed: React.FC<AnomalyFeedProps> = ({
  anomalies,
  onSelectBuilding,
}) => {
  return (
    <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">
            Anomaly Alert Feed & Engineering Recommendations
          </h3>
          <p className="text-xs text-slate-400">
            Prioritized by 90-day financial waste impact
          </p>
        </div>
        <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 font-mono text-xs text-slate-300">
          {anomalies.length} active patterns
        </span>
      </div>

      <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
        {anomalies.map((item, idx) => {
          const isCritical = item.severity === "critical";
          return (
            <div
              key={`${item.building_id}-${item.anomaly_type}-${idx}`}
              onClick={() => onSelectBuilding(item.building_id)}
              className="cursor-pointer rounded-lg border border-slate-800/90 bg-slate-950/60 p-3 transition hover:border-cyan-500/40 hover:bg-slate-900/70"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                      isCritical
                        ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                        : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                    }`}
                  >
                    {item.severity}
                  </span>
                  <span className="text-sm font-semibold text-slate-100">
                    {item.title}
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                    {item.system}
                  </span>
                </div>
                <div className="font-mono text-xs text-rose-300">
                  ${item.waste_cost_usd.toLocaleString()} lost ({item.waste_kwh.toLocaleString()} kWh)
                </div>
              </div>

              <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-400">
                <span className="font-mono text-slate-300">
                  {item.building_name || item.building_id}
                </span>
                <span>|</span>
                <span>{item.occurrences.toLocaleString()} intervals flagged</span>
              </div>

              <div className="mt-2 flex items-start gap-2 rounded bg-slate-900/90 p-2 text-xs text-slate-300">
                <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
                <span>{item.recommendation}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
