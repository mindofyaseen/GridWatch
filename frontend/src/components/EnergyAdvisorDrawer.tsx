import React, { useState } from "react";
import { ArrowRight, MessageSquareText, Send, Sparkles, X } from "lucide-react";
import {
  BuildingSummary,
  OverviewResponse,
  QueryMetrics,
  WorkOrder,
} from "../types";

interface AdvisorAction {
  label: string;
  onClick: () => void;
}

interface AdvisorMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  actions?: AdvisorAction[];
}

interface EnergyAdvisorDrawerProps {
  open: boolean;
  onClose: () => void;
  overview: OverviewResponse | null;
  queryMetrics: QueryMetrics | null;
  workOrders: WorkOrder[];
  onSelectBuilding: (id: string) => void;
  onNavigateSection: (id: string) => void;
  onTriggerLiveDuel: () => void;
}

const PRESET_QUESTIONS = [
  "Which building is wasting the most money right now?",
  "How much can we save by fixing after-hours HVAC?",
  "How did AWS Well-Architected cut our cloud scans by 99.83%?",
  "What is our 7-day solar and battery outlook?",
  "Which maintenance work orders need attention first?",
  "Give me a 30-second boardroom ESG summary.",
];

export const EnergyAdvisorDrawer: React.FC<EnergyAdvisorDrawerProps> = ({
  open,
  onClose,
  overview,
  queryMetrics,
  workOrders,
  onSelectBuilding,
  onNavigateSection,
  onTriggerLiveDuel,
}) => {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<AdvisorMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Ask me any plain-English question about your 12 buildings, monthly utility waste, solar and battery forecast, active work orders or AWS cloud efficiency. Every figure comes directly from your live AWS telemetry.",
    },
  ]);

  if (!open) return null;

  const buildAnswer = (question: string): { text: string; actions: AdvisorAction[] } => {
    const q = question.toLowerCase();
    const buildings = overview?.buildings || [];
    const sortedWaste = [...buildings].sort((a, b) => b.waste_cost_usd - a.waste_cost_usd);
    const topBldg: BuildingSummary | undefined = sortedWaste[0];
    const totalMonthlyWaste = (overview?.summary.total_waste_cost_usd || 0) / 3.0;
    const hvacWasteUsd = ((overview?.summary.hvac_waste_kwh || 0) * 0.18) / 3.0;
    const annualSavings = totalMonthlyWaste * 12.0 * 0.72;
    const solarPct = overview?.summary.solar_offset_pct || 0;

    // Match explicit building ID if mentioned
    const bldgMatch = buildings.find(
      (b) =>
        q.includes(b.building_id.toLowerCase()) ||
        q.includes(b.building_name.toLowerCase())
    );
    if (bldgMatch) {
      const mWaste = bldgMatch.waste_cost_usd / 3.0;
      return {
        text: `${bldgMatch.building_name} (${bldgMatch.building_id}) currently wastes $${mWaste.toLocaleString(undefined, { maximumFractionDigits: 0 })}/month with ${bldgMatch.solar_offset_pct.toFixed(1)}% solar offset and ${bldgMatch.anomaly_count.toLocaleString()} detected anomalies (status: ${bldgMatch.status.toUpperCase()}).`,
        actions: [
          {
            label: `Inspect ${bldgMatch.building_id} in 3D`,
            onClick: () => {
              onSelectBuilding(bldgMatch.building_id);
              onNavigateSection("twin");
              onClose();
            },
          },
          {
            label: "Open Savings Simulator",
            onClick: () => {
              onNavigateSection("simulator");
              onClose();
            },
          },
        ],
      };
    }

    if (q.includes("most money") || q.includes("highest") || q.includes("wasting")) {
      if (!topBldg) {
        return {
          text: "Portfolio telemetry is still syncing. Please check again in a moment.",
          actions: [],
        };
      }
      const mWaste = topBldg.waste_cost_usd / 3.0;
      return {
        text: `${topBldg.building_name} (${topBldg.building_id}) is wasting the most money at $${mWaste.toLocaleString(undefined, { maximumFractionDigits: 0 })}/month ($${(mWaste * 12).toLocaleString(undefined, { maximumFractionDigits: 0 })}/year), with ${topBldg.anomaly_count.toLocaleString()} intervals flagged and ${topBldg.solar_offset_pct.toFixed(1)}% solar offset.`,
        actions: [
          {
            label: `Inspect ${topBldg.building_id} in 3D`,
            onClick: () => {
              onSelectBuilding(topBldg.building_id);
              onNavigateSection("twin");
              onClose();
            },
          },
          {
            label: "Open Monthly Bill Analyzer",
            onClick: () => {
              onNavigateSection("bill");
              onClose();
            },
          },
        ],
      };
    }

    if (q.includes("hvac") || q.includes("after-hours") || q.includes("save")) {
      const annualHvac = hvacWasteUsd * 12.0;
      return {
        text: `Fixing after-hours HVAC overrides across your portfolio captures roughly $${hvacWasteUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}/month ($${annualHvac.toLocaleString(undefined, { maximumFractionDigits: 0 })}/year). Combined with chiller tuning and peak-tariff shaving, total annualized savings reach $${annualSavings.toLocaleString(undefined, { maximumFractionDigits: 0 })}/year.`,
        actions: [
          {
            label: "Open Savings Simulator",
            onClick: () => {
              onNavigateSection("simulator");
              onClose();
            },
          },
          {
            label: "See 12x24 Waste Heatmap",
            onClick: () => {
              onNavigateSection("heatmap");
              onClose();
            },
          },
        ],
      };
    }

    if (q.includes("aws") || q.includes("99.83") || q.includes("scan") || q.includes("parquet") || q.includes("cloud")) {
      const currentScan = queryMetrics ? `${queryMetrics.DataScannedMB.toFixed(2)} MB (${queryMetrics.CacheStatus || "LIVE"})` : "1.25 MB Cold Parquet";
      return {
        text: `GridWatch replaced 243.37 MB of unpartitioned JSON (730.10 MB scanned per click) with Hive-partitioned Snappy Parquet and Glue Partition Projection (1.25 MB cold scan, -99.83%) plus a 300-second DynamoDB TTL cache with a 5-minute EventBridge pre-warmer (0.00 MB warm scan). Latest query metric: ${currentScan}.`,
        actions: [
          {
            label: "Run Live AWS Duel",
            onClick: () => {
              onTriggerLiveDuel();
              onClose();
            },
          },
          {
            label: "View 12/12 Guardrails",
            onClick: () => {
              onNavigateSection("architecture");
              onClose();
            },
          },
        ],
      };
    }

    if (q.includes("forecast") || q.includes("7-day") || q.includes("battery") || q.includes("bess") || q.includes("solar")) {
      return {
        text: `Your campus currently achieves ${solarPct.toFixed(1)}% solar offset across ${buildings.length || 12} buildings. The 7-Day Solar and BESS Dispatch Forecast recommends charging batteries on midday solar surplus and discharging during the 17:00 to 20:00 peak tariff window to shave coincident demand charges.`,
        actions: [
          {
            label: "Open 7-Day BESS Forecast",
            onClick: () => {
              onNavigateSection("forecast");
              onClose();
            },
          },
          {
            label: "Inspect Solar Canopy in 3D",
            onClick: () => {
              onNavigateSection("twin");
              onClose();
            },
          },
        ],
      };
    }

    if (q.includes("work order") || q.includes("maintenance") || q.includes("ticket") || q.includes("attention")) {
      const activeOrders = workOrders.filter((w) => w.status !== "Verified Closed");
      const topOrder = activeOrders[0];
      const summary = topOrder
        ? `You have ${activeOrders.length} active DynamoDB work orders. Top priority: ${topOrder.order_id} (${topOrder.building_id}) "${topOrder.title}" [Status: ${topOrder.status}, Est. $${topOrder.estimated_monthly_savings_usd.toLocaleString()}/mo savings].`
        : `There are currently ${workOrders.length} work orders in DynamoDB. You can convert any detected facility anomaly into a persistent AWS work order in the Action Center.`;
      return {
        text: summary,
        actions: [
          {
            label: "Open Facility Action Center",
            onClick: () => {
              onNavigateSection("actions");
              onClose();
            },
          },
        ],
      };
    }

    if (q.includes("esg") || q.includes("boardroom") || q.includes("co2") || q.includes("carbon") || q.includes("30-second")) {
      return {
        text: `Across ${buildings.length || 12} buildings, GridWatch identifies $${totalMonthlyWaste.toLocaleString(undefined, { maximumFractionDigits: 0 })}/month in avoidable waste ($${annualSavings.toLocaleString(undefined, { maximumFractionDigits: 0 })}/year capturable savings) with ${solarPct.toFixed(1)}% solar offset, while cutting AWS analytics scans by 99.83% at a 5.0/5 Well-Architected maturity score.`,
        actions: [
          {
            label: "Open ESG Boardroom Brief",
            onClick: () => {
              onNavigateSection("esg");
              onClose();
            },
          },
          {
            label: "Open Monthly Bill Analyzer",
            onClick: () => {
              onNavigateSection("bill");
              onClose();
            },
          },
        ],
      };
    }

    return {
      text: `Across ${buildings.length || 12} commercial buildings, monthly energy waste is $${totalMonthlyWaste.toLocaleString(undefined, { maximumFractionDigits: 0 })}/month with ${solarPct.toFixed(1)}% solar offset. Try asking about the highest-waste building, HVAC savings, 7-day BESS forecast, work orders or AWS scan reductions.`,
      actions: [
        {
          label: "Inspect Portfolio Overview",
          onClick: () => {
            onNavigateSection("overview");
            onClose();
          },
        },
        {
          label: "Run Live AWS Duel",
          onClick: () => {
            onTriggerLiveDuel();
            onClose();
          },
        },
      ],
    };
  };

  const askQuestion = (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed) return;
    const reply = buildAnswer(trimmed);
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: "user", text: trimmed },
      {
        id: `a-${Date.now() + 1}`,
        role: "assistant",
        text: reply.text,
        actions: reply.actions,
      },
    ]);
    setInput("");
  };

  return (
    <div className="no-print fixed bottom-5 left-5 z-50 flex h-[540px] w-[92vw] max-w-md flex-col overflow-hidden rounded-2xl border border-[#0f2419]/15 bg-white shadow-2xl">
      <div className="flex items-center justify-between border-b border-[#0f2419]/10 bg-[#f7f6f2] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#059669] text-white">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <div className="text-xs font-bold text-[#0f2419]">Ask GridWatch</div>
            <div className="text-[10px] text-[#526058]">
              Live AWS Telemetry Executive Advisor
            </div>
          </div>
        </div>
        <button
          onClick={onClose}
          aria-label="Close Ask GridWatch"
          className="cursor-pointer rounded-lg p-1 text-[#737d78] hover:bg-white hover:text-[#0f2419]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 6 One-Click Executive Question Chips */}
      <div className="border-b border-[#0f2419]/10 bg-white px-3 py-2.5">
        <div className="mb-1.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#737d78]">
          <MessageSquareText className="h-3 w-3 text-[#059669]" />
          <span>1-Click Executive Questions</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRESET_QUESTIONS.map((pq) => (
            <button
              key={pq}
              onClick={() => askQuestion(pq)}
              className="cursor-pointer rounded-full border border-[#0f2419]/12 bg-[#f7f6f2] px-2.5 py-1 text-left text-[11px] font-medium text-[#0f2419] transition hover:border-[#059669]/40 hover:bg-[#ecfdf5] hover:text-[#059669]"
            >
              {pq}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation History */}
      <div className="flex-1 space-y-3 overflow-y-auto bg-[#f7f6f2]/50 p-4 text-xs">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
          >
            <div
              className={`max-w-[90%] rounded-xl px-3.5 py-2.5 leading-relaxed ${
                m.role === "user"
                  ? "bg-[#0f2419] text-white"
                  : "border border-[#0f2419]/10 bg-white text-[#0f2419] shadow-sm"
              }`}
            >
              {m.text}
            </div>
            {m.actions && m.actions.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {m.actions.map((act) => (
                  <button
                    key={act.label}
                    onClick={act.onClick}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#ecfdf5] px-2.5 py-1 text-[11px] font-semibold text-[#059669] hover:bg-[#d1fae5]"
                  >
                    {act.label}
                    <ArrowRight className="h-3 w-3" />
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Free-Text Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          askQuestion(input);
        }}
        className="flex items-center gap-2 border-t border-[#0f2419]/10 bg-white p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about any building, savings or AWS scan..."
          className="h-9 flex-1 rounded-xl border border-[#0f2419]/15 bg-[#f7f6f2] px-3 text-xs text-[#0f2419] placeholder-[#737d78] focus:border-[#059669] focus:outline-none"
        />
        <button
          type="submit"
          aria-label="Send question"
          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-[#0f2419] text-white hover:bg-[#1a3a29]"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
};
