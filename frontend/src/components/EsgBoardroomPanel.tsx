import React, { useEffect, useState } from "react";
import { Cloud, Leaf, Printer, RefreshCw, TreePine } from "lucide-react";
import { fetchEsgBrief } from "../api";
import { EsgBriefResponse } from "../types";
import { InfoTip } from "./InfoTip";

export const EsgBoardroomPanel: React.FC = () => {
  const [data, setData] = useState<EsgBriefResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBrief = async (nocache = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchEsgBrief(nocache);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load ESG brief");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBrief(false);
  }, []);

  return (
    <div className="space-y-6">
      <div className="solar-card print-light-card rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#059669]">
              <Leaf className="h-4 w-4" />
              <span>Dual-Carbon Boardroom Report (Scope 2 + Cloud Footprint)</span>
            </div>
            <h2 className="mt-1 text-xl font-bold text-[#0f2419]">
              Executive ESG and Cloud FinOps Impact Brief
            </h2>
            <p className="mt-1 text-sm text-[#526058]">
              Combines campus facility Scope 2 decarbonization potential with AWS Athena and Graviton2 cloud carbon avoidance.
            </p>
          </div>

          <div className="no-print flex items-center gap-2">
            <button
              onClick={() => void loadBrief(true)}
              className="flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#0f2419]/15 bg-white px-3 text-xs font-medium text-[#0f2419] hover:bg-[#efece5]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-[#059669]" : ""}`} />
              Refresh live data
            </button>
            <button
              onClick={() => window.print()}
              className="flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-[#0f2419] px-4 text-xs font-semibold text-white hover:bg-[#1a3a29]"
            >
              <Printer className="h-4 w-4" />
              Print / Save PDF Executive Brief
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-[#dc2626]/30 bg-[#fef2f2] p-4 text-xs text-[#991b1b]">
            {error}
          </div>
        )}

        {loading && !data ? (
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-28 animate-pulse rounded-xl bg-[#efece5]" />
            ))}
          </div>
        ) : (
          data && (
            <>
              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="print-light-card rounded-xl border border-[#0f2419]/10 bg-[#f7f6f2] p-4">
                  <div className="text-xs text-[#737d78]">Annualized Waste</div>
                  <div className="mt-1.5 font-mono text-xl font-bold text-[#dc2626]">
                    ${data.campusImpact.annualUsdWasted.toLocaleString()}
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-[#526058]">
                    {(data.campusImpact.annualKwhWasted / 1000).toLocaleString()} MWh/yr
                  </div>
                </div>

                <div className="print-light-card rounded-xl border border-[#0f2419]/10 bg-[#f7f6f2] p-4">
                  <div className="text-xs text-[#737d78]">
                    Projected Savings (72% capture)
                  </div>
                  <div className="mt-1.5 font-mono text-xl font-bold text-[#059669]">
                    ${data.campusImpact.projectedAnnualSavingsUsd.toLocaleString()}
                  </div>
                  <div className="mt-1 text-[11px] text-[#526058]">
                    HVAC setback + chiller reset
                  </div>
                </div>

                <div className="print-light-card rounded-xl border border-[#0f2419]/10 bg-[#f7f6f2] p-4">
                  <div className="flex items-center text-xs text-[#737d78]">
                    Avoidable Scope 2 CO2
                    <InfoTip
                      term="Scope 2 CO2"
                      explanation="Indirect greenhouse gas emissions created by the grid electricity your buildings purchase from the utility."
                    />
                  </div>
                  <div className="mt-1.5 font-mono text-xl font-bold text-[#0284c7]">
                    {data.campusImpact.avoidableCo2Tons.toLocaleString()} t/yr
                  </div>
                  <div className="mt-1 text-[11px] text-[#526058]">
                    EPA 0.386 kg CO2/kWh
                  </div>
                </div>

                <div className="print-light-card rounded-xl border border-[#0f2419]/10 bg-[#f7f6f2] p-4">
                  <div className="text-xs text-[#737d78]">Equivalent Cars Removed</div>
                  <div className="mt-1.5 font-mono text-xl font-bold text-[#0f2419]">
                    {data.campusImpact.equivalentCarsRemoved.toLocaleString()}
                  </div>
                  <div className="mt-1 text-[11px] text-[#526058]">
                    4.6 metric tons CO2/vehicle
                  </div>
                </div>

                <div className="print-light-card rounded-xl border border-[#0f2419]/10 bg-[#f7f6f2] p-4">
                  <div className="flex items-center gap-1 text-xs text-[#737d78]">
                    <TreePine className="h-3.5 w-3.5 text-[#059669]" />
                    Tree Seedlings Equivalent
                  </div>
                  <div className="mt-1.5 font-mono text-xl font-bold text-[#0f2419]">
                    {data.campusImpact.equivalentTreesPlanted.toLocaleString()}
                  </div>
                  <div className="mt-1 text-[11px] text-[#526058]">
                    {data.campusImpact.solarOffsetPct}% campus solar offset
                  </div>
                </div>
              </div>

              <div className="print-light-card mt-6 rounded-xl border border-[#0f2419]/10 bg-[#f7f6f2] p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#0f2419]">
                    <Cloud className="h-4 w-4 text-[#0284c7]" />
                    <span>Cloud Architecture Carbon and Cost Avoidance at Enterprise Scale</span>
                  </div>
                  <span className="font-mono text-[11px] text-[#737d78]">
                    95% DynamoDB cache hit + 5% Snappy Parquet scan
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#0f2419]/10 text-[#737d78]">
                        <th className="py-2.5 pr-4 font-medium">Monthly Analytics Queries</th>
                        <th className="py-2.5 pr-4 font-medium">v1 Unpartitioned JSON (GB)</th>
                        <th className="py-2.5 pr-4 font-medium">v4 Parquet + Cache (GB)</th>
                        <th className="py-2.5 pr-4 font-medium">Scan Avoided (GB)</th>
                        <th className="py-2.5 pr-4 font-medium">AWS Athena Savings</th>
                        <th className="py-2.5 font-medium">Cloud CO2 Avoided</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#0f2419]/10 font-mono">
                      {data.cloudImpactScales.map((row) => (
                        <tr key={row.monthlyQueries} className="text-[#0f2419]">
                          <td className="py-3 pr-4 font-semibold">
                            {row.monthlyQueries.toLocaleString()} / mo
                          </td>
                          <td className="py-3 pr-4 text-[#dc2626]">
                            {row.v1ScannedGB.toLocaleString()} GB
                          </td>
                          <td className="py-3 pr-4 text-[#059669]">
                            {row.v4ScannedGB.toLocaleString()} GB
                          </td>
                          <td className="py-3 pr-4 text-[#0284c7]">
                            {row.dataAvoidedGB.toLocaleString()} GB
                          </td>
                          <td className="py-3 pr-4 font-semibold text-[#059669]">
                            ${row.awsCostSavedUsd.toLocaleString()}/mo
                          </td>
                          <td className="py-3 font-semibold text-[#059669]">
                            {row.cloudCo2AvoidedKg.toLocaleString()} kg CO2/mo
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )
        )}
      </div>
    </div>
  );
};
