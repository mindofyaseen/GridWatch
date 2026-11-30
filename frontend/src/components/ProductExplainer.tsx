import React from "react";
import { ArrowRight, BatteryCharging, Building2, Cpu, HelpCircle, Radar } from "lucide-react";

interface ProductExplainerProps {
  onNavigateSection: (id: string) => void;
  onStartTour: () => void;
  onInspectHighestWaste: () => void;
  onTriggerLiveDuel: () => void;
}

export const ProductExplainer: React.FC<ProductExplainerProps> = ({
  onNavigateSection,
  onStartTour,
  onInspectHighestWaste,
  onTriggerLiveDuel,
}) => {
  const steps = [
    {
      step: "01",
      icon: Radar,
      title: "Spot Hidden Energy Waste",
      plainEnglish:
        "Commercial buildings waste 15% to 30% of electricity on after-hours HVAC, drifting chillers and peak-tariff EV spikes.",
      actionLabel: "See 12x24 Waste Heatmap",
      target: "heatmap",
      accent: "text-[#dc2626] bg-[#fef2f2]",
    },
    {
      step: "02",
      icon: Building2,
      title: "Inspect & Simulate in 3D",
      plainEnglish:
        "Click any building in the 24-hour 3D solar campus, test equipment faults and calculate dollar ROI before spending capital.",
      actionLabel: "Open 3D Solar Campus",
      target: "twin",
      accent: "text-[#d97706] bg-[#fffbeb]",
    },
    {
      step: "03",
      icon: BatteryCharging,
      title: "Dispatch Battery & Track Work",
      plainEnglish:
        "Schedule 7-day solar and BESS battery discharge to shave peak utility bills, then create persistent AWS maintenance work orders.",
      actionLabel: "Open 7-Day BESS Forecast",
      target: "forecast",
      accent: "text-[#059669] bg-[#ecfdf5]",
    },
    {
      step: "04",
      icon: Cpu,
      title: "Proven Green Cloud Architecture",
      plainEnglish:
        "Unlike legacy dashboards that scan gigabytes of raw JSON per click, GridWatch cuts Athena scans by 99.83% using Parquet and DynamoDB.",
      actionLabel: "Run Live AWS Duel",
      target: "architecture",
      accent: "text-[#0284c7] bg-[#f0f9ff]",
    },
  ];

  return (
    <section className="border-t border-[#0f2419]/10 py-10">
      <div className="solar-card rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#059669]">
              <HelpCircle className="h-4 w-4 text-[#f59e0b]" />
              <span>New to GridWatch? Here Is What We Built</span>
            </div>
            <h2 className="mt-1 text-xl font-semibold text-[#0f2419]">
              A plain-English command center that turns smart-meter data into lower utility bills
            </h2>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[#526058]">
              GridWatch monitors 12 commercial buildings, rooftop solar arrays and battery storage in real time. Whether you are a CFO tracking dollar savings, a facility engineer fixing HVAC waste or a cloud architect verifying AWS efficiency, everything starts in four simple steps below.
            </p>
          </div>

          <button
            onClick={onStartTour}
            className="flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-[#0f2419] px-4 text-xs font-semibold text-white transition hover:bg-[#1a3a29]"
          >
            Take 60-Second Interactive Tour
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* 3 One-Click Starter Scenario Buttons */}
        <div className="mt-5 flex flex-wrap items-center gap-2.5 rounded-xl border border-[#0f2419]/10 bg-[#f7f6f2] p-3">
          <span className="mr-1 text-xs font-semibold text-[#526058]">Try a 1-click scenario:</span>
          <button
            onClick={onInspectHighestWaste}
            className="cursor-pointer rounded-lg border border-[#dc2626]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#dc2626] transition hover:bg-[#fef2f2]"
          >
            Show Me Where Money Is Wasted
          </button>
          <button
            onClick={onTriggerLiveDuel}
            className="cursor-pointer rounded-lg border border-[#0284c7]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#0284c7] transition hover:bg-[#f0f9ff]"
          >
            Watch AWS Cut Data Scans by 99.83%
          </button>
          <button
            onClick={() => onNavigateSection("simulator")}
            className="cursor-pointer rounded-lg border border-[#059669]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#059669] transition hover:bg-[#ecfdf5]"
          >
            Calculate My Annual Savings
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s) => {
            const Icon = s.icon;
            return (
              <div
                key={s.step}
                className="flex flex-col justify-between rounded-xl border border-[#0f2419]/10 bg-[#f7f6f2] p-4"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${s.accent}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#737d78]">
                      STEP {s.step}
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-[#0f2419]">{s.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#526058]">
                    {s.plainEnglish}
                  </p>
                </div>

                <button
                  onClick={() => onNavigateSection(s.target)}
                  className="mt-4 flex cursor-pointer items-center gap-1 text-left text-xs font-semibold text-[#059669] hover:underline"
                >
                  {s.actionLabel}
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
