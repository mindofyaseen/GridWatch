import React from "react";
import { AlertTriangle, DollarSign, Flame, Sun } from "lucide-react";

interface KpiCardsProps {
  wasteKwh: number;
  solarOffsetPct: number;
  wasteCostUsd: number;
  anomalyCount: number;
  scopeLabel: string;
}

export const KpiCards: React.FC<KpiCardsProps> = ({
  wasteKwh,
  solarOffsetPct,
  wasteCostUsd,
  anomalyCount,
  scopeLabel,
}) => {
  const monthlyImpact = wasteCostUsd / 3.0;

  const cards = [
    {
      label: "Total Energy Waste",
      value: `${wasteKwh.toLocaleString(undefined, { maximumFractionDigits: 0 })} kWh`,
      sub: `${scopeLabel} 90-day window`,
      icon: Flame,
      accent: "text-rose-400 border-rose-500/20 bg-rose-500/5",
    },
    {
      label: "Solar Offset",
      value: `${solarOffsetPct.toFixed(1)}%`,
      sub: "Rooftop PV generation ratio",
      icon: Sun,
      accent: "text-emerald-400 border-emerald-500/20 bg-emerald-500/5",
    },
    {
      label: "Monthly Cost Impact",
      value: `$${monthlyImpact.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo`,
      sub: `$${wasteCostUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })} total 90-day waste`,
      icon: DollarSign,
      accent: "text-amber-400 border-amber-500/20 bg-amber-500/5",
    },
    {
      label: "Detected Anomalies",
      value: anomalyCount.toLocaleString(),
      sub: "HVAC, chiller, solar and peak events",
      icon: AlertTriangle,
      accent: "text-cyan-400 border-cyan-500/20 bg-cyan-500/5",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <div
            key={c.label}
            className="rounded-xl border border-slate-800 bg-[#0d1421] p-4 shadow-lg"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                {c.label}
              </span>
              <div className={`rounded-lg border p-2 ${c.accent}`}>
                <Icon className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-slate-100">
              {c.value}
            </div>
            <div className="mt-1 text-xs text-slate-400">{c.sub}</div>
          </div>
        );
      })}
    </div>
  );
};
