import React, { useEffect, useState } from "react";
import { BatteryCharging, Calendar, RefreshCw, Sun, Zap } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchForecast } from "../api";
import { BuildingSummary, ForecastResponse } from "../types";
import { InfoTip } from "./InfoTip";

interface ForecastPanelProps {
  buildings: BuildingSummary[];
  selectedBuildingId: string | null;
}

export const ForecastPanel: React.FC<ForecastPanelProps> = ({
  buildings,
  selectedBuildingId,
}) => {
  const [targetId, setTargetId] = useState<string>(selectedBuildingId || "BLDG-01");
  const [data, setData] = useState<ForecastResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (selectedBuildingId) {
      setTargetId(selectedBuildingId);
    }
  }, [selectedBuildingId]);

  const loadForecast = async (bid: string, nocache = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchForecast(bid, nocache);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load 7-day forecast");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadForecast(targetId, false);
  }, [targetId]);

  return (
    <div className="solar-card rounded-2xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#059669]">
            <BatteryCharging className="h-4 w-4 text-[#f59e0b]" />
            <span>7-Day Rolling Solar and BESS Dispatch Forecast</span>
            <InfoTip
              term="BESS Battery Dispatch"
              explanation="Charges on-site batteries using cheap midday solar power and discharges them in the evening to avoid expensive utility rates."
            />
          </div>
          <h3 className="mt-1 flex items-center text-xl font-semibold text-[#0f2419]">
            Peak-Tariff Shaving and Battery Dispatch Studio
            <InfoTip
              term="Peak Tariff Window"
              explanation="The evening hours (17:00 to 20:00) when utilities charge the highest electricity rates per kilowatt-hour."
            />
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            aria-label="Select facility for 7-day forecast"
            className="h-9 rounded-xl border border-[#0f2419]/15 bg-[#f7f6f2] px-3 text-xs font-medium text-[#0f2419] focus:border-[#059669] focus:outline-none"
          >
            {buildings.map((b) => (
              <option key={b.building_id} value={b.building_id}>
                {b.building_name} ({b.building_id})
              </option>
            ))}
          </select>

          <button
            onClick={() => void loadForecast(targetId, true)}
            className="flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#0f2419]/15 bg-white px-3 text-xs font-medium text-[#0f2419] hover:bg-[#efece5]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-[#059669]" : ""}`} />
            Recalculate
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-[#dc2626]/30 bg-[#fef2f2] p-4 text-xs text-[#991b1b]">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="mt-6 h-72 animate-pulse rounded-xl bg-[#efece5]" />
      ) : (
        data && (
          <div className="mt-6 space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#0f2419]/10 bg-[#f7f6f2] p-4">
                <div className="text-xs text-[#737d78]">Projected 7-Day Savings</div>
                <div className="mt-1 font-mono text-xl font-bold text-[#059669]">
                  ${data.summary.projected_7day_savings_usd.toLocaleString()}
                </div>
                <div className="mt-1 text-[11px] text-[#526058]">
                  BESS peak window {data.summary.recommended_bess_window}
                </div>
              </div>

              <div className="rounded-xl border border-[#0f2419]/10 bg-[#f7f6f2] p-4">
                <div className="flex items-center gap-1 text-xs text-[#737d78]">
                  <Sun className="h-3.5 w-3.5 text-[#f59e0b]" />
                  Solar Self-Consumption
                </div>
                <div className="mt-1 font-mono text-xl font-bold text-[#0f2419]">
                  {data.summary.solar_self_consumption_pct}%
                </div>
                <div className="mt-1 text-[11px] text-[#526058]">
                  Direct PV + daytime battery charge
                </div>
              </div>

              <div className="rounded-xl border border-[#0f2419]/10 bg-[#f7f6f2] p-4">
                <div className="flex items-center gap-1 text-xs text-[#737d78]">
                  <Zap className="h-3.5 w-3.5 text-[#0284c7]" />
                  Peak Demand Shaved
                </div>
                <div className="mt-1 font-mono text-xl font-bold text-[#0284c7]">
                  {data.summary.peak_kw_shaved} kW
                </div>
                <div className="mt-1 text-[11px] text-[#526058]">
                  Coincident evening demand cap
                </div>
              </div>

              <div className="rounded-xl border border-[#0f2419]/10 bg-[#f7f6f2] p-4">
                <div className="flex items-center gap-1 text-xs text-[#737d78]">
                  <Calendar className="h-3.5 w-3.5 text-[#059669]" />
                  7-Day CO2 Avoided
                </div>
                <div className="mt-1 font-mono text-xl font-bold text-[#0f2419]">
                  {data.summary.co2_avoided_kg.toLocaleString()} kg
                </div>
                <div className="mt-1 text-[11px] text-[#526058]">
                  Parquet baseline + BESS dispatch
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#0f2419]/10 bg-[#f7f6f2] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#0f2419]">
                  7-Day Energy Mix Forecast for {data.building_name} (kWh / day)
                </span>
                {data.query_metrics && (
                  <span className="font-mono text-[11px] text-[#737d78]">
                    {data.query_metrics.CacheStatus} | {data.query_metrics.DataScannedMB.toFixed(2)} MB
                  </span>
                )}
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.daily}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(15,36,25,0.08)" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#526058" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#526058" }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#ffffff",
                        borderColor: "rgba(15,36,25,0.15)",
                        borderRadius: "12px",
                        fontSize: "12px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar dataKey="solar_kwh" name="Rooftop Solar (kWh)" stackId="a" fill="#f59e0b" />
                    <Bar dataKey="bess_discharge_kwh" name="BESS Discharge (kWh)" stackId="a" fill="#059669" />
                    <Bar dataKey="grid_import_kwh" name="Grid Import (kWh)" stackId="a" fill="#0284c7" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )
      )}
    </div>
  );
};
