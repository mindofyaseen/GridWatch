import React, { useMemo, useState } from "react";
import { ArrowLeftRight, DollarSign, Receipt } from "lucide-react";
import { BuildingSummary } from "../types";

interface UtilityBillAnalyzerProps {
  buildings: BuildingSummary[];
  onSelectBuilding: (id: string) => void;
}

export function computeMonthlyBillBreakdown(b: {
  consumed_kwh: number;
  solar_generated_kwh: number;
  waste_cost_usd: number;
  hvac_waste_kwh: number;
  cost_usd: number;
}) {
  const monthlyGrossBill = b.cost_usd / 3.0;
  const afterHoursHvacUsd = (b.hvac_waste_kwh * 0.18) / 3.0;
  const totalWasteUsd = b.waste_cost_usd / 3.0;
  const peakSurchargeUsd = Math.max(0, totalWasteUsd - afterHoursHvacUsd);
  const coreOperationalUsd = Math.max(0, monthlyGrossBill - totalWasteUsd);
  const solarCreditUsd = (b.solar_generated_kwh * 0.17) / 3.0;
  const bessPeakCreditUsd = totalWasteUsd * 0.28 + solarCreditUsd * 0.14;
  const currentMonthlyBill = Math.max(0, coreOperationalUsd + afterHoursHvacUsd + peakSurchargeUsd);
  const optimizedMonthlyBill = Math.max(
    0,
    currentMonthlyBill - afterHoursHvacUsd * 0.78 - peakSurchargeUsd * 0.65 - bessPeakCreditUsd * 0.35
  );
  const netMonthlySavings = Math.max(0, currentMonthlyBill - optimizedMonthlyBill);
  const annualizedRoiUsd = netMonthlySavings * 12.0;

  return {
    coreOperationalUsd,
    afterHoursHvacUsd,
    peakSurchargeUsd,
    solarCreditUsd,
    bessPeakCreditUsd,
    currentMonthlyBill,
    optimizedMonthlyBill,
    netMonthlySavings,
    annualizedRoiUsd,
  };
}

export const UtilityBillAnalyzer: React.FC<UtilityBillAnalyzerProps> = ({
  buildings,
  onSelectBuilding,
}) => {
  const [scopeId, setScopeId] = useState<string>("ALL");
  const [compareA, setCompareA] = useState<string>("BLDG-01");
  const [compareB, setCompareB] = useState<string>("BLDG-07");

  const scopeAggregate = useMemo(() => {
    if (scopeId !== "ALL") {
      const found = buildings.find((b) => b.building_id === scopeId);
      if (found) return found;
    }
    return buildings.reduce(
      (acc, b) => ({
        consumed_kwh: acc.consumed_kwh + b.consumed_kwh,
        solar_generated_kwh: acc.solar_generated_kwh + b.solar_generated_kwh,
        waste_cost_usd: acc.waste_cost_usd + b.waste_cost_usd,
        hvac_waste_kwh: acc.hvac_waste_kwh + b.hvac_waste_kwh,
        cost_usd: acc.cost_usd + b.cost_usd,
      }),
      {
        consumed_kwh: 0,
        solar_generated_kwh: 0,
        waste_cost_usd: 0,
        hvac_waste_kwh: 0,
        cost_usd: 0,
      }
    );
  }, [buildings, scopeId]);

  const bill = useMemo(() => computeMonthlyBillBreakdown(scopeAggregate), [scopeAggregate]);
  const bldgA = buildings.find((b) => b.building_id === compareA) || buildings[0];
  const bldgB = buildings.find((b) => b.building_id === compareB) || buildings[1] || buildings[0];

  const getPriorityRecommendation = (b: BuildingSummary) => {
    if (b.hvac_waste_kwh > b.waste_kwh * 0.45) {
      return "Enforce 19:00 HVAC setback schedule";
    }
    if (b.solar_offset_pct < 22) {
      return "Clean PV array & verify inverter MPPT";
    }
    return "Shift EV & chiller load via 17:00 BESS dispatch";
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Itemized Monthly Utility Bill Waterfall */}
      <div className="solar-card rounded-2xl p-6 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#059669]">
              <Receipt className="h-4 w-4 text-[#f59e0b]" />
              <span>CFO Utility Bill Waterfall</span>
            </div>
            <h3 className="mt-1 text-lg font-semibold text-[#0f2419]">
              Monthly Utility Bill: Before vs After GridWatch
            </h3>
          </div>

          <select
            value={scopeId}
            onChange={(e) => setScopeId(e.target.value)}
            aria-label="Select utility bill scope"
            className="h-9 rounded-xl border border-[#0f2419]/15 bg-[#f7f6f2] px-3 text-xs font-medium text-[#0f2419]"
          >
            <option value="ALL">Entire 12-Building Campus</option>
            {buildings.map((b) => (
              <option key={b.building_id} value={b.building_id}>
                {b.building_name} ({b.building_id})
              </option>
            ))}
          </select>
        </div>

        <div className="mt-5 space-y-2.5 rounded-xl border border-[#0f2419]/10 bg-[#f7f6f2] p-4 text-xs">
          <div className="flex items-center justify-between py-1">
            <span className="text-[#526058]">Core Operational Load</span>
            <span className="font-mono font-semibold text-[#0f2419]">
              ${bill.coreOperationalUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-[#fef2f2] px-2.5 py-1.5">
            <span className="font-medium text-[#991b1b]">After-Hours HVAC Waste</span>
            <span className="font-mono font-semibold text-[#dc2626]">
              +${bill.afterHoursHvacUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-[#fffbeb] px-2.5 py-1.5">
            <span className="font-medium text-[#b45309]">Peak-Tariff Surcharge (5 PM to 8 PM)</span>
            <span className="font-mono font-semibold text-[#d97706]">
              +${bill.peakSurchargeUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-[#ecfdf5] px-2.5 py-1.5">
            <span className="font-medium text-[#059669]">Rooftop Solar Offset Credit</span>
            <span className="font-mono font-semibold text-[#059669]">
              -${bill.solarCreditUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-[#ecfdf5] px-2.5 py-1.5">
            <span className="font-medium text-[#059669]">BESS Battery Peak Shaving Credit</span>
            <span className="font-mono font-semibold text-[#059669]">
              -${bill.bessPeakCreditUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-[#0f2419]/10 bg-white p-3.5">
            <div className="text-[11px] text-[#737d78]">Current Monthly Bill</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#0f2419]">
              ${bill.currentMonthlyBill.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </div>
          </div>
          <div className="rounded-xl border border-[#059669]/25 bg-[#ecfdf5] p-3.5">
            <div className="text-[11px] text-[#059669]">Optimized With GridWatch</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#059669]">
              ${bill.optimizedMonthlyBill.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </div>
          </div>
          <div className="rounded-xl border border-[#0f2419]/15 bg-[#0f2419] p-3.5 text-white">
            <div className="flex items-center gap-1 text-[11px] text-white/80">
              <DollarSign className="h-3 w-3 text-[#f59e0b]" />
              Net Savings &amp; Annual ROI
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-[#f59e0b]">
              ${bill.netMonthlySavings.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo
            </div>
            <div className="font-mono text-[10px] text-white/80">
              ${bill.annualizedRoiUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}/yr annualized
            </div>
          </div>
        </div>
      </div>

      {/* Right: Side-by-Side 2-Building Benchmark Card */}
      <div className="solar-card rounded-2xl p-6 lg:col-span-5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#059669]">
          <ArrowLeftRight className="h-4 w-4 text-[#f59e0b]" />
          <span>2-Building Side-by-Side Benchmark</span>
        </div>
        <h3 className="mt-1 text-lg font-semibold text-[#0f2419]">
          Compare Any Two Facilities
        </h3>

        <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
          <select
            value={compareA}
            onChange={(e) => setCompareA(e.target.value)}
            aria-label="Building A"
            className="h-9 rounded-xl border border-[#0f2419]/15 bg-[#f7f6f2] px-2.5 font-medium text-[#0f2419]"
          >
            {buildings.map((b) => (
              <option key={b.building_id} value={b.building_id}>
                {b.building_id}: {b.building_name}
              </option>
            ))}
          </select>
          <select
            value={compareB}
            onChange={(e) => setCompareB(e.target.value)}
            aria-label="Building B"
            className="h-9 rounded-xl border border-[#0f2419]/15 bg-[#f7f6f2] px-2.5 font-medium text-[#0f2419]"
          >
            {buildings.map((b) => (
              <option key={b.building_id} value={b.building_id}>
                {b.building_id}: {b.building_name}
              </option>
            ))}
          </select>
        </div>

        {bldgA && bldgB && (
          <div className="mt-4 grid grid-cols-2 gap-3">
            {[bldgA, bldgB].map((b) => {
              const peakKw = Math.round((b.consumed_kwh / (90 * 24)) * 1.45);
              return (
                <div
                  key={b.building_id}
                  className="flex flex-col justify-between rounded-xl border border-[#0f2419]/10 bg-[#f7f6f2] p-3.5 text-xs"
                >
                  <div className="space-y-2.5">
                    <div>
                      <div className="font-mono text-[10px] text-[#737d78]">{b.building_id}</div>
                      <div className="truncate font-semibold text-[#0f2419]">{b.building_name}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#737d78]">Monthly Waste</div>
                      <div className="font-mono font-bold text-[#dc2626]">
                        ${(b.waste_cost_usd / 3.0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#737d78]">Solar Offset</div>
                      <div className="font-mono font-bold text-[#059669]">{b.solar_offset_pct}%</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#737d78]">Peak Demand</div>
                      <div className="font-mono font-semibold text-[#0f2419]">{peakKw} kW</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#737d78]">Active Anomalies</div>
                      <div className="font-mono font-semibold text-[#0f2419]">
                        {b.anomaly_count.toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white p-2 text-[11px] text-[#526058]">
                      <span className="font-semibold text-[#0f2419]">Priority:</span>{" "}
                      {getPriorityRecommendation(b)}
                    </div>
                  </div>
                  <button
                    onClick={() => onSelectBuilding(b.building_id)}
                    className="mt-3 h-8 w-full cursor-pointer rounded-lg border border-[#0f2419]/15 bg-white text-[11px] font-semibold text-[#0f2419] hover:bg-[#efece5]"
                  >
                    Inspect in 3D
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
