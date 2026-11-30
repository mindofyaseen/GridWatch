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
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div
        className={`rounded-xl border border-white/[0.08] bg-[#19191b] p-5 ${
          hourlyProfile && hourlyProfile.length > 0 ? "lg:col-span-7" : "lg:col-span-12"
        }`}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-[15px] font-medium text-[#ededed]">
              30-day energy consumption, solar and waste
            </h3>
            <p className="mt-0.5 text-[13px] text-[#85858b]">
              Daily kWh for {scopeLabel}
            </p>
          </div>
          <span className="font-mono text-xs text-[#85858b]">kWh / day</span>
        </div>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dailySeries}>
              <defs>
                <linearGradient id="solarFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#4cc38a" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#4cc38a" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(237,237,237,0.06)" />
              <XAxis
                dataKey="date"
                tick={{ fill: "#85858b", fontSize: 11, fontFamily: "IBM Plex Mono" }}
                tickFormatter={(v) => v.slice(5)}
                axisLine={{ stroke: "rgba(237,237,237,0.08)" }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: "#85858b", fontSize: 11, fontFamily: "IBM Plex Mono" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#141415",
                  borderColor: "rgba(237,237,237,0.12)",
                  borderRadius: "8px",
                  fontSize: "12px",
                  color: "#ededed",
                }}
              />
              <Area
                type="monotone"
                dataKey="consumed_kwh"
                name="Consumed kWh"
                stroke="#a1a1a6"
                strokeWidth={1.5}
                fill="none"
              />
              <Area
                type="monotone"
                dataKey="solar_generated_kwh"
                name="Solar kWh"
                stroke="#4cc38a"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#solarFill)"
              />
              <Area
                type="monotone"
                dataKey="waste_kwh"
                name="Waste kWh"
                stroke="#e5484d"
                strokeWidth={1.5}
                fill="none"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {hourlyProfile && hourlyProfile.length > 0 && (
        <div className="rounded-xl border border-white/[0.08] bg-[#19191b] p-5 lg:col-span-5">
          <div className="mb-4">
            <h3 className="text-[15px] font-medium text-[#ededed]">
              24-hour load profile
            </h3>
            <p className="mt-0.5 text-[13px] text-[#85858b]">
              Average 5-minute interval kWh
            </p>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourlyProfile}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(237,237,237,0.06)" />
                <XAxis
                  dataKey="hour"
                  tick={{ fill: "#85858b", fontSize: 11, fontFamily: "IBM Plex Mono" }}
                  tickFormatter={(v) => `${v}h`}
                  axisLine={{ stroke: "rgba(237,237,237,0.08)" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "#85858b", fontSize: 11, fontFamily: "IBM Plex Mono" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#141415",
                    borderColor: "rgba(237,237,237,0.12)",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="avg_consumed_kwh" name="Consumed" fill="#52525b" radius={[2, 2, 0, 0]} />
                <Bar dataKey="avg_waste_kwh" name="Waste" fill="#e5484d" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {equipmentData.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-white/[0.08] pt-3 text-xs">
              {equipmentData.map((eq) => (
                <div key={eq.name} className="flex items-center justify-between text-[#a1a1a6]">
                  <span>{eq.name}</span>
                  <span className="font-mono text-[#ededed]">{(eq.kwh / 1000).toFixed(0)} MWh</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
