import React, { useEffect, useState } from "react";
import { Flame, RefreshCw, Sun } from "lucide-react";
import { fetchHeatmap } from "../api";
import { HeatmapBuilding, HeatmapHourCell, HeatmapResponse } from "../types";

interface WasteHeatmapProps {
  onSelectBuilding: (buildingId: string) => void;
}

type HeatmapMetric = "waste_kw" | "waste_usd_hr" | "solar_offset_pct";

export const WasteHeatmap: React.FC<WasteHeatmapProps> = ({ onSelectBuilding }) => {
  const [data, setData] = useState<HeatmapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [metric, setMetric] = useState<HeatmapMetric>("waste_kw");
  const [hovered, setHovered] = useState<{
    building: HeatmapBuilding;
    cell: HeatmapHourCell;
  } | null>(null);

  const loadHeatmap = async (nocache = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchHeatmap(nocache);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load heatmap");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHeatmap(false);
  }, []);

  const getCellStyle = (cell: HeatmapHourCell): React.CSSProperties => {
    if (metric === "solar_offset_pct") {
      const ratio = Math.min(1, Math.max(0, cell.solar_offset_pct / 65));
      return {
        backgroundColor: `rgba(16, 185, 129, ${0.12 + ratio * 0.82})`,
      };
    }
    if (metric === "waste_usd_hr") {
      const ratio = Math.min(1, Math.max(0, cell.waste_usd_hr / 18));
      return {
        backgroundColor:
          ratio > 0.65
            ? `rgba(239, 68, 68, ${0.25 + ratio * 0.7})`
            : `rgba(245, 158, 11, ${0.15 + ratio * 0.7})`,
      };
    }
    const ratio = Math.min(1, Math.max(0, cell.waste_kw / 110));
    return {
      backgroundColor:
        ratio > 0.6
          ? `rgba(239, 68, 68, ${0.22 + ratio * 0.72})`
          : `rgba(245, 158, 11, ${0.14 + ratio * 0.68})`,
    };
  };

  return (
    <div className="solar-card rounded-2xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#06B6D4]">
            <Flame className="h-4 w-4 text-[#F59E0B]" />
            <span>12x24 Campus Load Matrix (90-Day Parquet Average)</span>
          </div>
          <h3 className="mt-1 text-lg font-semibold text-white">
            Building-by-Hour Waste and Solar Offset Heatmap
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-slate-700 bg-[#0B1120] p-1 text-xs">
            {[
              { id: "waste_kw" as const, label: "Waste (kW)" },
              { id: "waste_usd_hr" as const, label: "Waste ($/hr)" },
              { id: "solar_offset_pct" as const, label: "Solar Offset (%)" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setMetric(tab.id)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 font-medium transition ${
                  metric === tab.id
                    ? "bg-[#10B981] text-[#04140D]"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => void loadHeatmap(true)}
            className="flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs text-slate-200 hover:bg-slate-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-4 text-xs text-[#FCA5A5]">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="mt-5 space-y-2">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-8 animate-pulse rounded-lg bg-slate-800/80" />
          ))}
        </div>
      ) : (
        <div className="mt-5 overflow-x-auto">
          <div className="min-w-[820px]">
            {/* Hour Header */}
            <div className="mb-1.5 grid grid-cols-[175px_repeat(24,minmax(0,1fr))] gap-1 text-center font-mono text-[10px] text-slate-400">
              <div className="text-left">Facility</div>
              {Array.from({ length: 24 }, (_, h) => (
                <div key={h}>{String(h).padStart(2, "0")}</div>
              ))}
            </div>

            {/* Matrix Rows */}
            <div className="space-y-1">
              {(data?.buildings || []).map((b) => {
                const byHour = new Map(b.hours.map((c) => [c.hour, c]));
                return (
                  <div
                    key={b.building_id}
                    className="grid grid-cols-[175px_repeat(24,minmax(0,1fr))] items-center gap-1"
                  >
                    <button
                      onClick={() => onSelectBuilding(b.building_id)}
                      className="cursor-pointer truncate pr-2 text-left text-xs font-medium text-slate-200 hover:text-[#10B981]"
                      title={`${b.building_name} (${b.building_id})`}
                    >
                      <span className="font-mono text-[10px] text-slate-500">
                        {b.building_id}
                      </span>{" "}
                      {b.building_name}
                    </button>
                    {Array.from({ length: 24 }, (_, h) => {
                      const cell = byHour.get(h) || {
                        hour: h,
                        avg_kw: 0,
                        waste_kw: 0,
                        solar_kw: 0,
                        waste_usd_hr: 0,
                        solar_offset_pct: 0,
                        waste_intensity_pct: 0,
                      };
                      return (
                        <button
                          key={h}
                          onClick={() => onSelectBuilding(b.building_id)}
                          onMouseEnter={() => setHovered({ building: b, cell })}
                          onMouseLeave={() => setHovered(null)}
                          style={getCellStyle(cell)}
                          className="h-7 w-full cursor-pointer rounded border border-slate-900/40 transition-transform hover:scale-110 hover:border-white/70"
                          aria-label={`${b.building_name} ${h}:00`}
                        />
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Live Hover Inspection Bar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0B1120] px-4 py-2.5 text-xs">
        {hovered ? (
          <div className="flex flex-wrap items-center gap-4 font-mono">
            <span className="font-sans font-semibold text-white">
              {hovered.building.building_name} ({String(hovered.cell.hour).padStart(2, "0")}:00)
            </span>
            <span className="text-slate-300">Load {hovered.cell.avg_kw.toFixed(1)} kW</span>
            <span className="text-[#EF4444]">Waste {hovered.cell.waste_kw.toFixed(1)} kW</span>
            <span className="text-[#F59E0B]">${hovered.cell.waste_usd_hr.toFixed(2)}/hr</span>
            <span className="flex items-center gap-1 text-[#10B981]">
              <Sun className="h-3.5 w-3.5" />
              {hovered.cell.solar_offset_pct.toFixed(1)}% solar
            </span>
          </div>
        ) : (
          <div className="text-slate-400">
            Hover any cell to inspect hourly kW load, waste cost and solar generation. Click any row to inspect the facility.
          </div>
        )}
        {data?.query_metrics && (
          <div className="font-mono text-[11px] text-slate-400">
            Athena scan: {data.query_metrics.DataScannedMB.toFixed(2)} MB |{" "}
            {data.query_metrics.EngineExecutionTimeInMillis} ms
          </div>
        )}
      </div>
    </div>
  );
};
