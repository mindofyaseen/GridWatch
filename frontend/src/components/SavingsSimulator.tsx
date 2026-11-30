import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Calculator, DollarSign, Leaf, TrendingDown } from "lucide-react";

interface SavingsSimulatorProps {
  totalConsumedKwh: number;
  totalSolarKwh: number;
  totalWasteKwh: number;
  scopeLabel: string;
}

export const SavingsSimulator: React.FC<SavingsSimulatorProps> = ({
  totalConsumedKwh,
  totalSolarKwh,
  totalWasteKwh,
  scopeLabel,
}) => {
  const [tariff, setTariff] = useState(0.18);
  const [hvacCutoffPct, setHvacCutoffPct] = useState(50);
  const [solarTargetPct, setSolarTargetPct] = useState(65);
  const [chillerGainPct, setChillerGainPct] = useState(20);

  const applyPreset = (preset: "conservative" | "balanced" | "netzero") => {
    if (preset === "conservative") {
      setTariff(0.16);
      setHvacCutoffPct(30);
      setSolarTargetPct(45);
      setChillerGainPct(10);
    } else if (preset === "balanced") {
      setTariff(0.18);
      setHvacCutoffPct(55);
      setSolarTargetPct(68);
      setChillerGainPct(22);
    } else {
      setTariff(0.22);
      setHvacCutoffPct(85);
      setSolarTargetPct(90);
      setChillerGainPct(35);
    }
  };

  const results = useMemo(() => {
    // Annualize 90-day telemetry by multiplying by 4.055
    const annualFactor = 365.0 / 90.0;
    const annualConsumed = totalConsumedKwh * annualFactor;
    const annualWaste = totalWasteKwh * annualFactor;
    const annualSolar = totalSolarKwh * annualFactor;

    const hvacSavingsKwh = annualWaste * 0.52 * (hvacCutoffPct / 100.0);
    const chillerSavingsKwh = annualWaste * 0.31 * (chillerGainPct / 100.0);
    const currentSolarRatio = annualConsumed > 0 ? annualSolar / annualConsumed : 0.2;
    const targetSolarGainKwh = Math.max(
      0,
      annualConsumed * (solarTargetPct / 100.0 - currentSolarRatio) * 0.35
    );

    const totalSavedKwh = hvacSavingsKwh + chillerSavingsKwh + targetSolarGainKwh;
    const annualUsdSavings = totalSavedKwh * tariff;
    const baselineAnnualBill = Math.max(1, (annualConsumed - annualSolar) * tariff);
    const billReductionPct = Math.min(85, (annualUsdSavings / baselineAnnualBill) * 100.0);

    // Implementation capex estimate scales with intervention aggressiveness
    const estimatedCapex =
      18000 + hvacCutoffPct * 260 + chillerGainPct * 420 + solarTargetPct * 310;
    const paybackMonths =
      annualUsdSavings > 0 ? Math.max(1, (estimatedCapex / annualUsdSavings) * 12.0) : 0;

    // EPA average 0.386 kg CO2 per kWh
    const co2TonsAvoided = (totalSavedKwh * 0.386) / 1000.0;

    const breakdownChart = [
      {
        lever: "HVAC Cutoff",
        savingsUsd: Math.round(hvacSavingsKwh * tariff),
      },
      {
        lever: "Chiller COP",
        savingsUsd: Math.round(chillerSavingsKwh * tariff),
      },
      {
        lever: "Solar Self-Use",
        savingsUsd: Math.round(targetSolarGainKwh * tariff),
      },
    ];

    return {
      annualUsdSavings,
      billReductionPct,
      paybackMonths,
      co2TonsAvoided,
      totalSavedKwh,
      breakdownChart,
    };
  }, [
    totalConsumedKwh,
    totalSolarKwh,
    totalWasteKwh,
    tariff,
    hvacCutoffPct,
    solarTargetPct,
    chillerGainPct,
  ]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0d1421] p-4">
        <div>
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-cyan-400" />
            <h2 className="text-base font-semibold text-white">
              Savings & Tariff ROI Simulator
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Powered by live AWS telemetry for <span className="text-cyan-300">{scopeLabel}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => applyPreset("conservative")}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-500/50"
          >
            Conservative
          </button>
          <button
            onClick={() => applyPreset("balanced")}
            className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/20"
          >
            Balanced Operations
          </button>
          <button
            onClick={() => applyPreset("netzero")}
            className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/20"
          >
            Net-Zero Target
          </button>
        </div>
      </div>

      {/* Output KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-4">
          <div className="flex items-center justify-between text-xs uppercase text-slate-400">
            <span>Projected Annual Savings</span>
            <DollarSign className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-emerald-400">
            ${results.annualUsdSavings.toLocaleString(undefined, { maximumFractionDigits: 0 })}/yr
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {results.totalSavedKwh.toLocaleString(undefined, { maximumFractionDigits: 0 })} kWh recovered
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-4">
          <div className="flex items-center justify-between text-xs uppercase text-slate-400">
            <span>Monthly Bill Reduction</span>
            <TrendingDown className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-white">
            {results.billReductionPct.toFixed(1)}%
          </div>
          <div className="mt-1 text-xs text-slate-400">
            ${(results.annualUsdSavings / 12).toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo lower utility spend
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-4">
          <div className="flex items-center justify-between text-xs uppercase text-slate-400">
            <span>Estimated Payback</span>
            <Calculator className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-white">
            {results.paybackMonths.toFixed(1)} mo
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Estimated BMS & inverter ROI horizon
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-4">
          <div className="flex items-center justify-between text-xs uppercase text-slate-400">
            <span>Annual CO2 Avoided</span>
            <Leaf className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-white">
            {results.co2TonsAvoided.toLocaleString(undefined, { maximumFractionDigits: 1 })} tons
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Scope 2 grid emissions reduction
          </div>
        </div>
      </div>

      {/* Sliders & Savings Breakdown Chart */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-4 rounded-xl border border-slate-800 bg-[#0d1421] p-5">
          <h3 className="text-sm font-semibold text-white">Operational & Tariff Controls</h3>

          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="text-slate-300">Electricity Tariff ($/kWh)</span>
              <span className="font-mono font-semibold text-cyan-300">${tariff.toFixed(2)}/kWh</span>
            </div>
            <input
              type="range"
              min={0.08}
              max={0.45}
              step={0.01}
              value={tariff}
              onChange={(e) => setTariff(parseFloat(e.target.value))}
              className="w-full accent-cyan-400"
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="text-slate-300">After-Hours HVAC Cutoff (%)</span>
              <span className="font-mono font-semibold text-cyan-300">{hvacCutoffPct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={90}
              step={1}
              value={hvacCutoffPct}
              onChange={(e) => setHvacCutoffPct(parseInt(e.target.value, 10))}
              className="w-full accent-cyan-400"
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="text-slate-300">Solar Self-Consumption Target (%)</span>
              <span className="font-mono font-semibold text-emerald-300">{solarTargetPct}%</span>
            </div>
            <input
              type="range"
              min={15}
              max={95}
              step={1}
              value={solarTargetPct}
              onChange={(e) => setSolarTargetPct(parseInt(e.target.value, 10))}
              className="w-full accent-emerald-400"
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="text-slate-300">Chiller Efficiency Gain (%)</span>
              <span className="font-mono font-semibold text-amber-300">{chillerGainPct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={40}
              step={1}
              value={chillerGainPct}
              onChange={(e) => setChillerGainPct(parseInt(e.target.value, 10))}
              className="w-full accent-amber-400"
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-5">
          <h3 className="mb-1 text-sm font-semibold text-white">
            Projected Annual Savings by Optimization Lever
          </h3>
          <p className="mb-4 text-xs text-slate-400">
            Annualized USD impact per operational intervention
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={results.breakdownChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1b283d" />
                <XAxis dataKey="lever" tick={{ fill: "#94a3b8", fontSize: 12 }} />
                <YAxis tick={{ fill: "#94a3b8", fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#070b12",
                    borderColor: "#1b283d",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="savingsUsd" name="Annual Savings (USD)" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
