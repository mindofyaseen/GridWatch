import React, { useEffect, useState } from "react";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { fetchGuardrailsStatus } from "../api";
import { GuardrailsStatusResponse } from "../types";
import { InfoTip } from "./InfoTip";

export const GuardrailsPanel: React.FC = () => {
  const [status, setStatus] = useState<GuardrailsStatusResponse | null>(null);

  useEffect(() => {
    fetchGuardrailsStatus()
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);

  if (!status) {
    return null;
  }

  return (
    <div className="solar-card space-y-5 rounded-2xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#059669]" strokeWidth={1.75} />
          <h3 className="text-base font-semibold text-[#0f2419]">
            Automated Well-Architected CI fitness gate & guardrails
          </h3>
        </div>
        <span className="rounded-lg bg-[#ecfdf5] px-3 py-1 font-mono text-xs font-medium text-[#059669]">
          {status.fitnessChecks.length} / {status.fitnessChecks.length} guardrails active
        </span>
      </div>

      <div className="grid grid-cols-2 gap-4 border-y border-[#0f2419]/10 py-4 text-xs sm:grid-cols-4">
        <div>
          <div className="flex items-center text-[#737d78]">
            Compute architecture
            <InfoTip
              term="Graviton ARM64"
              explanation="AWS energy-efficient server processors that run GridWatch faster while using less electricity than legacy x86 chips."
            />
          </div>
          <div className="mt-1 font-mono font-semibold text-[#0f2419]">
            {status.architecture} ({status.tunedMemoryMb} MB)
          </div>
        </div>
        <div>
          <div className="text-[#737d78]">API rate throttling</div>
          <div className="mt-1 font-mono font-semibold text-[#0f2419]">
            {status.apiThrottling.rateLimit} req/s (burst {status.apiThrottling.burstLimit})
          </div>
        </div>
        <div>
          <div className="text-[#737d78]">Parquet partitions</div>
          <div className="mt-1 font-mono font-semibold text-[#059669]">
            {status.parquetPartitions.toLocaleString()} (Projection ON)
          </div>
        </div>
        <div>
          <div className="text-[#737d78]">Ops automation</div>
          <div className="mt-1 font-mono font-semibold text-[#0f2419]">
            {status.compactorSchedule} | {status.cloudwatchAlarms} alarms
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {status.fitnessChecks.map((chk) => (
          <div
            key={chk.id}
            className="flex items-center gap-2 rounded-xl border border-[#059669]/20 bg-[#ecfdf5]/60 px-3 py-2 text-xs"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#059669]" strokeWidth={1.75} />
            <div>
              <div className="font-mono text-[11px] font-semibold text-[#065f46]">{chk.id}</div>
              <div className="text-[#0f2419]">{chk.name}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
