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
import { Calculator, Leaf, TrendingDown } from "lucide-react";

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
  const [activePreset, setActivePreset] = useState<"conservative" | "balanced" | "netzero" | "custom">("balanced");

  const applyPreset = (preset: "conservative" | "balanced" | "netzero") => {
    setActivePreset(preset);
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

    const estimatedCapex =
      18000 + hvacCutoffPct * 260 + chillerGainPct * 420 + solarTargetPct * 310;
    const paybackMonths =
      annualUsdSavings > 0 ? Math.max(1, (estimatedCapex / annualUsdSavings) * 12.0) : 0;

    const co2TonsAvoided = (totalSavedKwh * 0.386) / 1000.0;

    const breakdownChart = [
      { lever: "HVAC Cutoff", savingsUsd: Math.round(hvacSavingsKwh * tariff) },
      { lever: "Chiller COP", savingsUsd: Math.round(chillerSavingsKwh * tariff) },
      { lever: "Solar Self-Use", savingsUsd: Math.round(targetSolarGainKwh * tariff) },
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
    <div className="space-y-6">
      <div className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-6">
        <div>
          <h2 className="text-lg font-semibold text-white">
            Savings & tariff ROI simulator
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Calibrated against live AWS telemetry for{" "}
            <span className="font-medium text-emerald-400">{scopeLabel}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "conservative" as const, label: "Conservative" },
            { id: "balanced" as const, label: "Balanced Operations" },
            { id: "netzero" as const, label: "Net-Zero Target" },
          ].map((p) => (
            <button
              key={p.id}
              onClick={() => applyPreset(p.id)}
              className={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                activePreset === p.id
                  ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                  : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Asymmetric Outcome Hero + Sliders */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="glass-panel space-y-5 rounded-2xl p-6 lg:col-span-5">
          <h3 className="text-sm font-semibold text-white">Operational & tariff controls</h3>

          <div>
            <div className="mb-1.5 flex justify-between text-xs">
              <span className="text-slate-300">Electricity tariff ($/kWh)</span>
              <span className="font-mono font-semibold text-cyan-300">${tariff.toFixed(2)}/kWh</span>
            </div>
            <input
              type="range"
              min={0.08}
              max={0.45}
              step={0.01}
              value={tariff}
              onChange={(e) => {
                setActivePreset("custom");
                setTariff(parseFloat(e.target.value));
              }}
              className="w-full cursor-pointer accent-cyan-400"
            />
          </div>

          <div>
            <div className="mb-1.5 flex justify-between text-xs">
              <span className="text-slate-300">After-hours HVAC cutoff (%)</span>
              <span className="font-mono font-semibold text-emerald-300">{hvacCutoffPct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={90}
              step={1}
              value={hvacCutoffPct}
              onChange={(e) => {
                setActivePreset("custom");
                setHvacCutoffPct(parseInt(e.target.value, 10));
              }}
              className="w-full cursor-pointer accent-emerald-400"
            />
          </div>

          <div>
            <div className="mb-1.5 flex justify-between text-xs">
              <span className="text-slate-300">Solar self-consumption target (%)</span>
              <span className="font-mono font-semibold text-emerald-300">{solarTargetPct}%</span>
            </div>
            <input
              type="range"
              min={15}
              max={95}
              step={1}
              value={solarTargetPct}
              onChange={(e) => {
                setActivePreset("custom");
                setSolarTargetPct(parseInt(e.target.value, 10));
              }}
              className="w-full cursor-pointer accent-emerald-400"
            />
          </div>

          <div>
            <div className="mb-1.5 flex justify-between text-xs">
              <span className="text-slate-300">Chiller efficiency gain (%)</span>
              <span className="font-mono font-semibold text-amber-300">{chillerGainPct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={40}
              step={1}
              value={chillerGainPct}
              onChange={(e) => {
                setActivePreset("custom");
                setChillerGainPct(parseInt(e.target.value, 10));
              }}
              className="w-full cursor-pointer accent-amber-400"
            />
          </div>
        </div>

        <div className="glass-panel flex flex-col justify-between rounded-2xl p-6 lg:col-span-7">
          <div className="grid grid-cols-1 gap-4 border-b border-white/[0.08] pb-5 sm:grid-cols-3">
            <div>
              <div className="text-xs text-slate-400">Projected annual savings</div>
              <div className="mt-1 font-mono text-3xl font-bold text-emerald-400">
                ${results.annualUsdSavings.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                {results.totalSavedKwh.toLocaleString(undefined, { maximumFractionDigits: 0 })} kWh/yr saved
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1 text-xs text-slate-400">
                <TrendingDown className="h-3.5 w-3.5 text-cyan-400" />
                Monthly bill reduction
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-white">
                {results.billReductionPct.toFixed(1)}%
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400">
                <Calculator className="h-3 w-3 text-amber-400" />
                Payback: {results.paybackMonths.toFixed(1)} mo
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1 text-xs text-slate-400">
                <Leaf className="h-3.5 w-3.5 text-emerald-400" />
                Annual CO2 avoided
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-white">
                {results.co2TonsAvoided.toLocaleString(undefined, { maximumFractionDigits: 1 })} t
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                Scope 2 grid reduction
              </div>
            </div>
          </div>

          <div className="mt-4 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={results.breakdownChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="lever" tick={{ fill: "#94a3b8", fontSize: 12 }} />
                <YAxis tick={{ fill: "#94a3b8", fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "rgba(255,255,255,0.12)",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="savingsUsd" name="Annual Savings (USD)" fill="#22c55e" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
