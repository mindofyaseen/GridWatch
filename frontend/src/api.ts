import { BuildingTelemetryResponse, OverviewResponse, QueryMetrics } from "./types";

const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

export async function fetchOverview(): Promise<OverviewResponse> {
  const res = await fetch(`${API_BASE}/api/overview`);
  if (!res.ok) {
    throw new Error(`Overview API error (${res.status})`);
  }
  return res.json();
}

export async function fetchBuildingTelemetry(buildingId: string): Promise<BuildingTelemetryResponse> {
  const res = await fetch(`${API_BASE}/api/buildings/${encodeURIComponent(buildingId)}/telemetry`);
  if (!res.ok) {
    throw new Error(`Building telemetry API error (${res.status})`);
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
