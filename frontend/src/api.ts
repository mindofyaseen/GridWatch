import {
  BuildingTelemetryResponse,
  DuelResponse,
  EsgBriefResponse,
  GuardrailsStatusResponse,
  HeatmapResponse,
  OverviewResponse,
  QueryMetrics,
} from "./types";

const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

export async function fetchOverview(nocache = false): Promise<OverviewResponse> {
  const suffix = nocache ? "?nocache=true" : "";
  const res = await fetch(`${API_BASE}/api/overview${suffix}`);
  if (!res.ok) {
    throw new Error(`Overview API error (${res.status})`);
  }
  return res.json();
}

export async function fetchBuildingTelemetry(
  buildingId: string,
  nocache = false
): Promise<BuildingTelemetryResponse> {
  const suffix = nocache ? "?nocache=true" : "";
  const res = await fetch(
    `${API_BASE}/api/buildings/${encodeURIComponent(buildingId)}/telemetry${suffix}`
  );
  if (!res.ok) {
    throw new Error(`Building telemetry API error (${res.status})`);
  }
  return res.json();
}

export async function fetchDuel(buildingId: string): Promise<DuelResponse> {
  const res = await fetch(`${API_BASE}/api/duel/${encodeURIComponent(buildingId)}`);
  if (!res.ok) {
    throw new Error(`Duel API error (${res.status})`);
  }
  return res.json();
}

export async function fetchGuardrailsStatus(): Promise<GuardrailsStatusResponse> {
  const res = await fetch(`${API_BASE}/api/guardrails/status`);
  if (!res.ok) {
    throw new Error(`Guardrails status API error (${res.status})`);
  }
  return res.json();
}

export async function fetchQueryMetrics(): Promise<QueryMetrics> {
  const res = await fetch(`${API_BASE}/api/query-metrics`);
  if (!res.ok) {
    throw new Error(`Query metrics API error (${res.status})`);
  }
  return res.json();
}

export async function fetchHeatmap(nocache = false): Promise<HeatmapResponse> {
  const suffix = nocache ? "?nocache=true" : "";
  const res = await fetch(`${API_BASE}/api/heatmap${suffix}`);
  if (!res.ok) {
    throw new Error(`Heatmap API error (${res.status})`);
  }
  return res.json();
}

export async function fetchEsgBrief(nocache = false): Promise<EsgBriefResponse> {
  const suffix = nocache ? "?nocache=true" : "";
  const res = await fetch(`${API_BASE}/api/esg-brief${suffix}`);
  if (!res.ok) {
    throw new Error(`ESG brief API error (${res.status})`);
  }
  return res.json();
}
