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
  const [hvacCutoffPct, setHvacCutoffPct] = useState(55);
  const [solarTargetPct, setSolarTargetPct] = useState(68);
  const [chillerGainPct, setChillerGainPct] = useState(22);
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
      { lever: "HVAC cutoff", savingsUsd: Math.round(hvacSavingsKwh * tariff) },
      { lever: "Chiller COP", savingsUsd: Math.round(chillerSavingsKwh * tariff) },
      { lever: "Solar self-use", savingsUsd: Math.round(targetSolarGainKwh * tariff) },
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-[28px] font-semibold tracking-tight text-[#0f2419]">
            Savings and tariff simulator
          </h2>
          <p className="mt-1 text-[14px] text-[#526058]">
            Calibrated against live AWS telemetry for {scopeLabel}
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
              className={`h-9 cursor-pointer rounded-lg border px-3.5 text-xs font-medium transition-colors duration-150 ${
                activePreset === p.id
                  ? "border-[#0f2419] bg-[#0f2419] text-[#0f2419]"
                  : "border-[#0f2419]/15 bg-white text-[#526058] hover:text-[#0f2419]"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="solar-card space-y-5 rounded-2xl p-6 lg:col-span-5">
          <div className="text-[15px] font-semibold text-[#0f2419]">Operational parameters</div>

          <div>
            <div className="mb-2 flex justify-between text-[13px]">
              <span className="text-[#526058]">Electricity tariff</span>
              <span className="font-mono font-medium text-[#0f2419]">${tariff.toFixed(2)} / kWh</span>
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
              className="w-full cursor-pointer accent-[#0f2419]"
            />
          </div>

          <div>
            <div className="mb-2 flex justify-between text-[13px]">
              <span className="text-[#526058]">After-hours HVAC cutoff</span>
              <span className="font-mono font-medium text-[#059669]">{hvacCutoffPct}%</span>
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
              className="w-full cursor-pointer accent-[#059669]"
            />
          </div>

          <div>
            <div className="mb-2 flex justify-between text-[13px]">
              <span className="text-[#526058]">Solar self-consumption target</span>
              <span className="font-mono font-medium text-[#d97706]">{solarTargetPct}%</span>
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
              className="w-full cursor-pointer accent-[#d97706]"
            />
          </div>

          <div>
            <div className="mb-2 flex justify-between text-[13px]">
              <span className="text-[#526058]">Chiller efficiency gain</span>
              <span className="font-mono font-medium text-[#0f2419]">{chillerGainPct}%</span>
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
              className="w-full cursor-pointer accent-[#0f2419]"
            />
          </div>
        </div>

        <div className="solar-card flex flex-col justify-between rounded-2xl p-6 lg:col-span-7">
          <div className="grid grid-cols-1 gap-4 border-b border-[#0f2419]/10 pb-5 sm:grid-cols-3">
            <div>
              <div className="text-[13px] text-[#526058]">Projected annual savings</div>
              <div className="mt-1.5 font-mono text-[28px] font-semibold leading-none text-[#059669]">
                ${results.annualUsdSavings.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </div>
              <div className="mt-2 text-xs text-[#737d78]">
                {results.totalSavedKwh.toLocaleString(undefined, { maximumFractionDigits: 0 })} kWh recovered
              </div>
            </div>

            <div>
              <div className="text-[13px] text-[#526058]">Monthly bill reduction</div>
              <div className="mt-1.5 font-mono text-[28px] font-semibold leading-none text-[#0f2419]">
                {results.billReductionPct.toFixed(1)}%
              </div>
              <div className="mt-2 text-xs text-[#737d78]">
                Payback {results.paybackMonths.toFixed(1)} months
              </div>
            </div>

            <div>
              <div className="text-[13px] text-[#526058]">Annual CO2 avoided</div>
              <div className="mt-1.5 font-mono text-[28px] font-semibold leading-none text-[#d97706]">
                {results.co2TonsAvoided.toLocaleString(undefined, { maximumFractionDigits: 1 })} t
              </div>
              <div className="mt-2 text-xs text-[#737d78]">
                Scope 2 grid reduction
              </div>
            </div>
          </div>

          <div className="mt-5 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={results.breakdownChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(15,36,25,0.07)" />
                <XAxis
                  dataKey="lever"
                  tick={{ fill: "#526058", fontSize: 12 }}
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
                <Bar dataKey="savingsUsd" name="Annual Savings (USD)" fill="#059669" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
