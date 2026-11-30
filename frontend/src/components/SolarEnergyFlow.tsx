import React from "react";
import { ArrowRight, Building2, Flame, Sun, Zap } from "lucide-react";

interface SolarEnergyFlowProps {
  consumedKwh: number;
  solarKwh: number;
  wasteKwh: number;
  wasteUsd: number;
  solarOffsetPct: number;
  scopeLabel: string;
}

export const SolarEnergyFlow: React.FC<SolarEnergyFlowProps> = ({
  consumedKwh,
  solarKwh,
  wasteKwh,
  wasteUsd,
  solarOffsetPct,
  scopeLabel,
}) => {
  const gridImportKwh = Math.max(0, consumedKwh - solarKwh);
  const monthlyWasteUsd = wasteUsd / 3.0;

  return (
    <div className="solar-card rounded-2xl p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#0f2419]">
            Live microgrid energy flow
          </h3>
          <p className="mt-0.5 text-xs text-[#526058]">
            90-day energy balance for {scopeLabel}
          </p>
        </div>
        <span className="rounded-lg bg-[#fef3c7] px-3 py-1 font-mono text-xs font-medium text-[#b45309]">
          {solarOffsetPct.toFixed(1)}% solar self-sufficiency
        </span>
      </div>

      <div className="grid grid-cols-1 items-center gap-3 lg:grid-cols-7">
        {/* Node 1: Rooftop Solar Generation */}
        <div className="rounded-xl border border-[#f59e0b]/30 bg-[#fffbeb] p-4 lg:col-span-2">
          <div className="flex items-center gap-2 text-xs font-medium text-[#b45309]">
            <Sun className="h-4 w-4 text-[#d97706]" strokeWidth={1.75} />
            <span>Rooftop solar generation</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#0f2419]">
            {(solarKwh / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 })} MWh
          </div>
          <div className="mt-1 text-xs text-[#78716c]">Clean PV array output</div>
        </div>

        <div className="hidden justify-center lg:flex">
          <ArrowRight className="h-5 w-5 text-[#d97706]" strokeWidth={1.75} />
        </div>

        {/* Node 2: Building Demand & Grid Import */}
        <div className="rounded-xl border border-[#0f2419]/10 bg-[#f7f6f2] p-4 lg:col-span-2">
          <div className="flex items-center gap-2 text-xs font-medium text-[#374151]">
            <Building2 className="h-4 w-4 text-[#059669]" strokeWidth={1.75} />
            <span>Facility consumption</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#0f2419]">
            {(consumedKwh / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 })} MWh
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-[#526058]">
            <Zap className="h-3.5 w-3.5 text-[#059669]" strokeWidth={1.75} />
            <span>Grid import: {(gridImportKwh / 1000).toLocaleString(undefined, { maximumFractionDigits: 0 })} MWh</span>
          </div>
        </div>

        <div className="hidden justify-center lg:flex">
          <ArrowRight className="h-5 w-5 text-[#dc2626]" strokeWidth={1.75} />
        </div>

        {/* Node 3: Avoidable Waste */}
        <div className="rounded-xl border border-[#dc2626]/20 bg-[#fef2f2] p-4 lg:col-span-1 lg:min-w-[190px]">
          <div className="flex items-center gap-2 text-xs font-medium text-[#b91c1c]">
            <Flame className="h-4 w-4 text-[#dc2626]" strokeWidth={1.75} />
            <span>Avoidable waste</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#991b1b]">
            ${monthlyWasteUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo
          </div>
          <div className="mt-1 font-mono text-xs text-[#b91c1c]">
            {(wasteKwh / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 })} MWh lost
          </div>
        </div>
      </div>
    </div>
  );
};
