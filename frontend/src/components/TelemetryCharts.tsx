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
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              30-Day Energy Consumption vs Solar & Waste
            </h3>
            <p className="text-xs text-slate-400">
              Daily smart-meter telemetry for {scopeLabel}
            </p>
          </div>
          <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-cyan-300">
            kWh / day
          </span>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dailySeries}>
              <defs>
                <linearGradient id="colorConsumed" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorSolar" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorWaste" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ef4444" stopOpacity={0.45} />
                  <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1b283d" />
              <XAxis
                dataKey="date"
                tick={{ fill: "#94a3b8", fontSize: 11 }}
                tickFormatter={(v) => v.slice(5)}
              />
              <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#070b12",
                  borderColor: "#1b283d",
                  borderRadius: "8px",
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
                stroke="#10b981"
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
        <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                24-Hour Load & Waste Profile
              </h3>
              <p className="text-xs text-slate-400">
                Average 5-minute interval kWh by hour of day
              </p>
            </div>
            {equipmentData.length > 0 && (
              <div className="flex gap-2 font-mono text-[10px] text-slate-300">
                {equipmentData.map((eq) => (
                  <span key={eq.name} className="rounded bg-slate-800/80 px-1.5 py-0.5">
                    {eq.name}: {(eq.kwh / 1000).toFixed(0)} MWh
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourlyProfile}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1b283d" />
                <XAxis
                  dataKey="hour"
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  tickFormatter={(v) => `${v}:00`}
                />
                <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#070b12",
                    borderColor: "#1b283d",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="avg_consumed_kwh" name="Avg Consumed kWh" fill="#38bdf8" radius={[3, 3, 0, 0]} />
                <Bar dataKey="avg_solar_kwh" name="Avg Solar kWh" fill="#10b981" radius={[3, 3, 0, 0]} />
                <Bar dataKey="avg_waste_kwh" name="Avg Waste kWh" fill="#ef4444" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Daily Waste Financial Impact
              </h3>
              <p className="text-xs text-slate-400">
                Estimated USD lost per day across active buildings
              </p>
            </div>
            <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-amber-300">
              USD / day
            </span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1b283d" />
                <XAxis
                  dataKey="date"
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  tickFormatter={(v) => v.slice(5)}
                />
                <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#070b12",
                    borderColor: "#1b283d",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="waste_cost_usd" name="Waste Cost (USD)" fill="#f59e0b" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
};
