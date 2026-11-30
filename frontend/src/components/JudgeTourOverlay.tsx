import React from "react";
import { ArrowRight, CheckCircle2, Compass, X } from "lucide-react";

export type AppSectionId =
  | "overview"
  | "twin"
  | "heatmap"
  | "duel"
  | "esg"
  | "simulator"
  | "actions"
  | "guardrails";

interface JudgeTourOverlayProps {
  open: boolean;
  stepIndex: number;
  onStepChange: (nextStep: number) => void;
  onNavigateTab: (tab: AppSectionId) => void;
  onClose: () => void;
}

const TOUR_STEPS: {
  title: string;
  tab: AppSectionId;
  badge: string;
  summary: string;
  highlight: string;
}[] = [
  {
    title: "1. Executive Portfolio & ROI Triage",
    tab: "overview",
    badge: "CFO & Facility View",
    summary:
      "Start with live 90-day smart-meter portfolio metrics across 12 commercial buildings, isolating highest-waste facilities and annualized savings.",
    highlight: "Powered by a single consolidated Athena GROUPING SETS query + DynamoDB 300s TTL cache.",
  },
  {
    title: "2. 24-Hour Sun-Arc 3D Digital Twin",
    tab: "twin",
    badge: "Interactive 3D + Fault Injection",
    summary:
      "Scrub the 24-hour sun arc to watch solar irradiance, rooftop PV output and BESS battery charge respond in real time, or inject a live HVAC/chiller fault.",
    highlight: "Includes solar canopy carport, Substation BESS hub and side-by-side building comparison.",
  },
  {
    title: "3. Live AWS v1 vs v4 Architecture Duel",
    tab: "duel",
    badge: "Live Proof on Real AWS",
    summary:
      "Trigger 3 real backend calls on the same 90-day dataset: Legacy Raw JSON (730.10 MB), Cold Partitioned Snappy Parquet (1.25 MB, -99.83%) and Warm DynamoDB Cache (0.00 MB).",
    highlight: "Live data scanned, latency, Athena cost and cloud CO2 are returned directly from AWS.",
  },
  {
    title: "4. Dual-Carbon ESG Brief & 10/10 Guardrails",
    tab: "esg",
    badge: "0 Open WA Findings",
    summary:
      "Review campus Scope 2 CO2 reductions alongside cloud carbon avoidance at 1M queries/month, backed by a 10-check Well-Architected CI fitness gate.",
    highlight: "Export a clean Executive Brief via Print / Save PDF.",
  },
];

export const JudgeTourOverlay: React.FC<JudgeTourOverlayProps> = ({
  open,
  stepIndex,
  onStepChange,
  onNavigateTab,
  onClose,
}) => {
  if (!open) return null;
  const step = TOUR_STEPS[stepIndex] || TOUR_STEPS[0];
  const isLast = stepIndex >= TOUR_STEPS.length - 1;

  const goToStep = (idx: number) => {
    const target = TOUR_STEPS[idx];
    if (!target) return;
    onStepChange(idx);
    onNavigateTab(target.tab);
  };

  return (
    <div className="no-print fixed bottom-5 right-5 z-50 w-[92vw] max-w-md rounded-2xl border border-[#0f2419]/15 bg-white/95 p-5 shadow-2xl backdrop-blur">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#059669]">
          <Compass className="h-4 w-4" />
          <span>60s Guided Tour ({stepIndex + 1} / {TOUR_STEPS.length})</span>
        </div>
        <button
          onClick={onClose}
          className="cursor-pointer rounded-lg p-1 text-[#737d78] hover:bg-[#f7f6f2] hover:text-[#0f2419]"
          aria-label="Close guided tour"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-2 inline-block rounded-full bg-[#ecfdf5] px-2.5 py-0.5 text-[11px] font-medium text-[#059669]">
        {step.badge}
      </div>

      <h4 className="mt-2 text-base font-bold text-[#0f2419]">{step.title}</h4>
      <p className="mt-1.5 text-xs leading-relaxed text-[#526058]">{step.summary}</p>
      <div className="mt-2.5 rounded-xl border border-[#0f2419]/10 bg-[#f7f6f2] px-3 py-2 text-[11px] font-medium text-[#059669]">
        {step.highlight}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {TOUR_STEPS.map((_, idx) => (
            <button
              key={idx}
              onClick={() => goToStep(idx)}
              className={`h-2 cursor-pointer rounded-full transition-all ${
                idx === stepIndex ? "w-6 bg-[#059669]" : "w-2 bg-[#cbd5e1] hover:bg-[#94a3b8]"
              }`}
              aria-label={`Tour step ${idx + 1}`}
            />
          ))}
        </div>

        <div className="flex items-center gap-2">
          {stepIndex > 0 && (
            <button
              onClick={() => goToStep(stepIndex - 1)}
              className="h-8 cursor-pointer rounded-lg border border-[#0f2419]/15 bg-white px-3 text-xs font-medium text-[#0f2419] hover:bg-[#f7f6f2]"
            >
              Back
            </button>
          )}
          {!isLast ? (
            <button
              onClick={() => goToStep(stepIndex + 1)}
              className="flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-[#0f2419] px-3.5 text-xs font-semibold text-white hover:bg-[#1a3a29]"
            >
              Next
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              onClick={onClose}
              className="flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-[#059669] px-3.5 text-xs font-semibold text-white hover:bg-[#047857]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Finish Tour
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
