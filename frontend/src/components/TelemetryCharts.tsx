import React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DailyPoint, HourlyPoint } from "../types";

interface TelemetryChartsProps {
  dailySeries: DailyPoint[];
  hourlyProfile?: HourlyPoint[];
  equipmentBreakdown?: {
    hvac_kwh: number;
    lighting_kwh: number;
    chiller_kwh: number;
    ev_charger_kwh: number;
  };
  scopeLabel: string;
}

export const TelemetryCharts: React.FC<TelemetryChartsProps> = ({
  dailySeries,
  hourlyProfile,
  equipmentBreakdown,
  scopeLabel,
}) => {
  const equipmentData = equipmentBreakdown
    ? [
        { name: "HVAC", kwh: equipmentBreakdown.hvac_kwh },
        { name: "Chiller", kwh: equipmentBreakdown.chiller_kwh },
        { name: "Lighting", kwh: equipmentBreakdown.lighting_kwh },
        { name: "EV Chargers", kwh: equipmentBreakdown.ev_charger_kwh },
      ]
    : [];

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <div className="glass-panel rounded-2xl p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-white">
              30-day consumption, solar and waste
            </h3>
            <p className="text-xs text-slate-400">
              Daily kWh telemetry for {scopeLabel}
            </p>
          </div>
          <span className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono text-[11px] text-cyan-300">
            kWh / day
          </span>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dailySeries}>
              <defs>
                <linearGradient id="colorConsumed" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorSolar" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22c55e" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorWaste" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ef4444" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
              <XAxis
                dataKey="date"
                tick={{ fill: "#94a3b8", fontSize: 11 }}
                tickFormatter={(v) => v.slice(5)}
              />
              <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0f172a",
                  borderColor: "rgba(255,255,255,0.12)",
                  borderRadius: "10px",
                  fontSize: "12px",
                }}
              />
              <Area
                type="monotone"
                dataKey="consumed_kwh"
                name="Consumed kWh"
                stroke="#38bdf8"
                fillOpacity={1}
                fill="url(#colorConsumed)"
              />
              <Area
                type="monotone"
                dataKey="solar_generated_kwh"
                name="Solar kWh"
                stroke="#22c55e"
                fillOpacity={1}
                fill="url(#colorSolar)"
              />
              <Area
                type="monotone"
                dataKey="waste_kwh"
                name="Waste kWh"
                stroke="#ef4444"
                fillOpacity={1}
                fill="url(#colorWaste)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {hourlyProfile && hourlyProfile.length > 0 ? (
        <div className="glass-panel rounded-2xl p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">
                24-hour load and waste profile
              </h3>
              <p className="text-xs text-slate-400">
                Average 5-minute interval kWh by hour of day
              </p>
            </div>
            {equipmentData.length > 0 && (
              <div className="flex flex-wrap gap-1.5 font-mono text-[10px] text-slate-300">
                {equipmentData.map((eq) => (
                  <span key={eq.name} className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5">
                    {eq.name}: {(eq.kwh / 1000).toFixed(0)} MWh
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourlyProfile}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis
                  dataKey="hour"
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  tickFormatter={(v) => `${v}:00`}
                />
                <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "rgba(255,255,255,0.12)",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="avg_consumed_kwh" name="Avg Consumed kWh" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="avg_solar_kwh" name="Avg Solar kWh" fill="#22c55e" radius={[4, 4, 0, 0]} />
                <Bar dataKey="avg_waste_kwh" name="Avg Waste kWh" fill="#ef4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : (
        <div className="glass-panel rounded-2xl p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Daily waste financial impact
              </h3>
              <p className="text-xs text-slate-400">
                Estimated USD lost per day across active buildings
              </p>
            </div>
            <span className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono text-[11px] text-amber-300">
              USD / day
            </span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis
                  dataKey="date"
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  tickFormatter={(v) => v.slice(5)}
                />
                <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "rgba(255,255,255,0.12)",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="waste_cost_usd" name="Waste Cost (USD)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
};
