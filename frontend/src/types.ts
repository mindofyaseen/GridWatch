export interface QueryMetrics {
  DataScannedInBytes: number;
  DataScannedMB: number;
  EngineExecutionTimeInMillis: number;
  EstimatedQueryCostUSD: number;
  EstimatedCO2Grams: number;
  CacheStatus?: "COLD PARQUET" | "WARM CACHE" | string;
  QueryExecutionId?: string;
  Endpoint?: string;
  Timestamp?: string;
}

export interface BuildingSummary {
  building_id: string;
  building_name: string;
  building_type: string;
  region_zone: string;
  consumed_kwh: number;
  solar_generated_kwh: number;
  waste_kwh: number;
  hvac_waste_kwh: number;
  cost_usd: number;
  waste_cost_usd: number;
  solar_offset_pct: number;
  waste_pct: number;
  anomaly_count: number;
  critical_count: number;
  status: "optimal" | "drift" | "critical";
}

export interface DailyPoint {
  date: string;
  consumed_kwh: number;
  solar_generated_kwh: number;
  waste_kwh: number;
  waste_cost_usd: number;
}

export interface HourlyPoint {
  hour: number;
  avg_consumed_kwh: number;
  avg_solar_kwh: number;
  avg_waste_kwh: number;
}

export interface AnomalyAlert {
  building_id: string;
  building_name?: string;
  anomaly_type: string;
  title: string;
  system: string;
  severity: string;
  occurrences: number;
  waste_kwh: number;
  waste_cost_usd: number;
  last_seen: string;
  recommendation: string;
}

export interface OverviewResponse {
  summary: {
    total_consumed_kwh: number;
    total_solar_kwh: number;
    total_waste_kwh: number;
    hvac_waste_kwh: number;
    total_cost_usd: number;
    total_waste_cost_usd: number;
    peak_tariff_cost_usd: number;
    solar_offset_pct: number;
    anomaly_count: number;
    building_count: number;
  };
  buildings: BuildingSummary[];
  daily_series: DailyPoint[];
  anomalies: AnomalyAlert[];
  query_metrics: QueryMetrics;
}

export interface BuildingTelemetryResponse {
  building_id: string;
  summary: {
    consumed_kwh: number;
    solar_generated_kwh: number;
    waste_kwh: number;
    waste_cost_usd: number;
    solar_offset_pct: number;
    anomaly_count: number;
  };
  equipment_breakdown: {
    hvac_kwh: number;
    lighting_kwh: number;
    chiller_kwh: number;
    ev_charger_kwh: number;
  };
  daily_series: DailyPoint[];
  hourly_profile: HourlyPoint[];
  anomalies: AnomalyAlert[];
  query_metrics: QueryMetrics;
}

export interface DuelModeStats {
  dataScannedBytes: number;
  dataScannedMB: number;
  engineExecutionMs: number;
  wallLatencyMs: number;
  estimatedCostUsd: number;
  estimatedCo2Grams: number;
}

export interface DuelResponse {
  building_id: string;
  timestamp: string;
  v1_legacy_json: DuelModeStats;
  v2_cold_parquet: DuelModeStats;
  v2_warm_cache: DuelModeStats;
  comparisons: {
    coldScanReductionPct: number;
    warmScanReductionPct: number;
    coldLatencyReductionPct: number;
    warmLatencyReductionPct: number;
    coldCo2ReductionPct: number;
    warmCo2ReductionPct: number;
  };
}

export interface GuardrailsStatusResponse {
  timestamp: string;
  architecture: string;
  runtime: string;
  tunedMemoryMb: number;
  apiThrottling: { rateLimit: number; burstLimit: number };
  s3Lifecycle: string;
  primaryGlueTable: string;
  legacyGlueTable: string;
  parquetPartitions: number;
  partitionProjection: boolean;
  cacheTable: string;
  cacheTtlSeconds: number;
  compactorSchedule: string;
  cloudwatchAlarms: number;
  fitnessChecks: { id: string; name: string; status: string }[];
}
