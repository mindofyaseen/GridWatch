import {
  AlertRule,
  BuildingTelemetryResponse,
  DuelResponse,
  EsgBriefResponse,
  ForecastResponse,
  GuardrailsStatusResponse,
  HeatmapResponse,
  IngestResponse,
  OverviewResponse,
  QueryMetrics,
  WorkOrder,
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

export async function fetchForecast(buildingId: string, nocache = false): Promise<ForecastResponse> {
  const suffix = nocache ? "?nocache=true" : "";
  const res = await fetch(`${API_BASE}/api/forecast/${encodeURIComponent(buildingId)}${suffix}`);
  if (!res.ok) {
    throw new Error(`Forecast API error (${res.status})`);
  }
  return res.json();
}

export async function fetchRules(): Promise<{ rules: AlertRule[] }> {
  const res = await fetch(`${API_BASE}/api/rules`);
  if (!res.ok) throw new Error(`Rules API error (${res.status})`);
  return res.json();
}

export async function createRule(payload: Omit<AlertRule, "rule_id">): Promise<{ rule: AlertRule }> {
  const res = await fetch(`${API_BASE}/api/rules`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Create rule error (${res.status})`);
  return res.json();
}

export async function updateRule(ruleId: string, patch: Partial<AlertRule>): Promise<{ rule: AlertRule }> {
  const res = await fetch(`${API_BASE}/api/rules/${encodeURIComponent(ruleId)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error(`Update rule error (${res.status})`);
  return res.json();
}

export async function deleteRule(ruleId: string): Promise<{ deleted: boolean }> {
  const res = await fetch(`${API_BASE}/api/rules/${encodeURIComponent(ruleId)}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(`Delete rule error (${res.status})`);
  return res.json();
}

export async function fetchWorkOrders(): Promise<{ workorders: WorkOrder[] }> {
  const res = await fetch(`${API_BASE}/api/workorders`);
  if (!res.ok) throw new Error(`Work orders API error (${res.status})`);
  return res.json();
}

export async function createWorkOrder(payload: {
  building_id: string;
  title: string;
  category: string;
  severity: string;
  assignee: string;
  estimated_monthly_savings_usd: number;
  notes: string;
}): Promise<{ workorder: WorkOrder }> {
  const res = await fetch(`${API_BASE}/api/workorders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Create work order error (${res.status})`);
  return res.json();
}

export async function updateWorkOrder(
  orderId: string,
  patch: Partial<Pick<WorkOrder, "status" | "assignee" | "notes">>
): Promise<{ workorder: WorkOrder }> {
  const res = await fetch(`${API_BASE}/api/workorders/${encodeURIComponent(orderId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error(`Update work order error (${res.status})`);
  return res.json();
}

export async function deleteWorkOrder(orderId: string): Promise<{ deleted: boolean }> {
  const res = await fetch(`${API_BASE}/api/workorders/${encodeURIComponent(orderId)}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(`Delete work order error (${res.status})`);
  return res.json();
}

export async function ingestTelemetry(payload: {
  building_id: string;
  grid_kw: number;
  solar_kw: number;
  hvac_kw: number;
  lighting_kw: number;
  tariff_usd_per_kwh: number;
}): Promise<IngestResponse> {
  const res = await fetch(`${API_BASE}/api/ingest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Ingest API error (${res.status})`);
  return res.json();
}
