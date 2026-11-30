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
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div
        className={`solar-card rounded-2xl p-6 ${
          hourlyProfile && hourlyProfile.length > 0 ? "lg:col-span-7" : "lg:col-span-12"
        }`}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-[#0f2419]">
              30-day solar generation, consumption and waste
            </h3>
            <p className="mt-0.5 text-[13px] text-[#526058]">
              Daily kWh for {scopeLabel}
            </p>
          </div>
          <span className="font-mono text-xs text-[#737d78]">kWh / day</span>
        </div>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dailySeries}>
              <defs>
                <linearGradient id="solarGoldFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(15,36,25,0.07)" />
              <XAxis
                dataKey="date"
                tick={{ fill: "#737d78", fontSize: 11, fontFamily: "JetBrains Mono" }}
                tickFormatter={(v) => v.slice(5)}
                axisLine={{ stroke: "rgba(15,36,25,0.1)" }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: "#737d78", fontSize: 11, fontFamily: "JetBrains Mono" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#ffffff",
                  borderColor: "rgba(15,36,25,0.12)",
                  borderRadius: "10px",
                  fontSize: "12px",
                  color: "#0f2419",
                }}
              />
              <Area
                type="monotone"
                dataKey="consumed_kwh"
                name="Consumed kWh"
                stroke="#0f2419"
                strokeWidth={1.75}
                fill="none"
              />
              <Area
                type="monotone"
                dataKey="solar_generated_kwh"
                name="Solar kWh"
                stroke="#d97706"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#solarGoldFill)"
              />
              <Area
                type="monotone"
                dataKey="waste_kwh"
                name="Waste kWh"
                stroke="#dc2626"
                strokeWidth={1.5}
                fill="none"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {hourlyProfile && hourlyProfile.length > 0 && (
        <div className="solar-card rounded-2xl p-6 lg:col-span-5">
          <div className="mb-4">
            <h3 className="text-base font-semibold text-[#0f2419]">
              24-hour load profile
            </h3>
            <p className="mt-0.5 text-[13px] text-[#526058]">
              Average 5-minute interval kWh
            </p>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourlyProfile}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(15,36,25,0.07)" />
                <XAxis
                  dataKey="hour"
                  tick={{ fill: "#737d78", fontSize: 11, fontFamily: "JetBrains Mono" }}
                  tickFormatter={(v) => `${v}h`}
                  axisLine={{ stroke: "rgba(15,36,25,0.1)" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "#737d78", fontSize: 11, fontFamily: "JetBrains Mono" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#ffffff",
                    borderColor: "rgba(15,36,25,0.12)",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="avg_consumed_kwh" name="Consumed" fill="#94a3b8" radius={[3, 3, 0, 0]} />
                <Bar dataKey="avg_solar_kwh" name="Solar" fill="#f59e0b" radius={[3, 3, 0, 0]} />
                <Bar dataKey="avg_waste_kwh" name="Waste" fill="#dc2626" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {equipmentData.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[#0f2419]/10 pt-3 text-xs">
              {equipmentData.map((eq) => (
                <div key={eq.name} className="flex items-center justify-between text-[#526058]">
                  <span>{eq.name}</span>
                  <span className="font-mono font-medium text-[#0f2419]">
                    {(eq.kwh / 1000).toFixed(0)} MWh
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
