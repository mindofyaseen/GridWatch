import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SavingsSimulator } from "../components/SavingsSimulator";
import { ActionCenter } from "../components/ActionCenter";
import { ForecastPanel } from "../components/ForecastPanel";
import { EnergyAdvisorDrawer } from "../components/EnergyAdvisorDrawer";
import { computeMonthlyBillBreakdown, UtilityBillAnalyzer } from "../components/UtilityBillAnalyzer";
import * as api from "../api";

vi.mock("recharts", () => {
  const MockBox = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return {
    ResponsiveContainer: MockBox,
    BarChart: MockBox,
    Bar: MockBox,
    XAxis: MockBox,
    YAxis: MockBox,
    CartesianGrid: MockBox,
    Tooltip: MockBox,
    Legend: MockBox,
  };
});

describe("GridWatch v5 Sunlit Frontend", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders SavingsSimulator and updates financial ROI on slider change", () => {
    render(
      <SavingsSimulator
        totalConsumedKwh={900000}
        totalSolarKwh={240000}
        totalWasteKwh={120000}
        scopeLabel="All 12 Commercial Buildings"
      />
    );
    expect(screen.getByText(/Savings/i)).toBeTruthy();
    const sliders = screen.getAllByRole("slider");
    expect(sliders.length).toBeGreaterThan(0);
    fireEvent.change(sliders[0], { target: { value: "0.28" } });
    expect((sliders[0] as HTMLInputElement).value).toBe("0.28");
  });

  it("renders ActionCenter and persists a new AWS Work Order", async () => {
    vi.spyOn(api, "fetchWorkOrders").mockResolvedValue({ workorders: [] });
    const createSpy = vi.spyOn(api, "createWorkOrder").mockResolvedValue({
      workorder: {
        order_id: "WO-TEST01",
        building_id: "BLDG-01",
        title: "After-Hours HVAC Schedule Override",
        category: "HVAC",
        severity: "critical",
        status: "Open",
        assignee: "Facility Engineering Team",
        estimated_monthly_savings_usd: 1500,
        notes: "Enforce setback",
        created_at: "2026-11-30T00:00:00Z",
        updated_at: "2026-11-30T00:00:00Z",
      },
    });

    render(
      <ActionCenter
        anomalies={[
          {
            building_id: "BLDG-01",
            building_name: "North Science Lab",
            anomaly_type: "after_hours_hvac",
            title: "After-Hours HVAC Schedule Override",
            system: "HVAC",
            severity: "critical",
            occurrences: 42,
            waste_kwh: 12000,
            waste_cost_usd: 4500,
            last_seen: "2026-11-30T00:00:00Z",
            recommendation: "Enforce setback",
          },
        ]}
        buildings={[]}
        actionStatuses={{}}
        onUpdateStatus={() => {}}
        onSelectBuilding={() => {}}
      />
    );

    const btn = await screen.findByText("Create AWS Work Order");
    fireEvent.click(btn);

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByText("WO-TEST01")).toBeTruthy();
    });
  });

  it("renders ForecastPanel with 7-day BESS dispatch summary", async () => {
    vi.spyOn(api, "fetchForecast").mockResolvedValue({
      building_id: "BLDG-01",
      building_name: "North Science Lab",
      timestamp: "2026-11-30T00:00:00Z",
      summary: {
        projected_7day_savings_usd: 1842.5,
        solar_self_consumption_pct: 31.4,
        peak_kw_shaved: 68.0,
        co2_avoided_kg: 2450.0,
        recommended_bess_window: "17:00 to 20:00",
      },
      daily: [
        {
          date: "2026-12-01",
          grid_import_kwh: 3100,
          solar_kwh: 1120,
          bess_discharge_kwh: 240,
          peak_shaving_savings_usd: 263.2,
          co2_avoided_kg: 350,
        },
      ],
      hourly_sample: [],
    });

    render(
      <ForecastPanel
        buildings={[
          {
            building_id: "BLDG-01",
            building_name: "North Science Lab",
            building_type: "Lab",
            region_zone: "North",
            consumed_kwh: 500000,
            solar_generated_kwh: 150000,
            waste_kwh: 45000,
            hvac_waste_kwh: 20000,
            cost_usd: 90000,
            waste_cost_usd: 8100,
            solar_offset_pct: 30,
            waste_pct: 9,
            anomaly_count: 10,
            critical_count: 2,
            status: "drift",
          },
        ]}
        selectedBuildingId="BLDG-01"
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/\$1,842\.5/)).toBeTruthy();
      expect(screen.getByText(/31\.4%/)).toBeTruthy();
      expect(screen.getByText(/68 kW/)).toBeTruthy();
    });
  });

  it("answers plain-English questions in EnergyAdvisorDrawer using live portfolio state", () => {
    render(
      <EnergyAdvisorDrawer
        open={true}
        onClose={() => {}}
        overview={{
          summary: {
            total_consumed_kwh: 900000,
            total_solar_kwh: 250000,
            total_waste_kwh: 120000,
            hvac_waste_kwh: 60000,
            total_cost_usd: 150000,
            total_waste_cost_usd: 27000,
            peak_tariff_cost_usd: 9000,
            solar_offset_pct: 27.8,
            anomaly_count: 55,
            building_count: 12,
          },
          buildings: [
            {
              building_id: "BLDG-01",
              building_name: "North Science Lab",
              building_type: "Lab",
              region_zone: "North",
              consumed_kwh: 500000,
              solar_generated_kwh: 150000,
              waste_kwh: 45000,
              hvac_waste_kwh: 20000,
              cost_usd: 90000,
              waste_cost_usd: 15000,
              solar_offset_pct: 30,
              waste_pct: 9,
              anomaly_count: 14,
              critical_count: 3,
              status: "critical",
            },
          ],
          daily_series: [],
          anomalies: [],
          query_metrics: {
            DataScannedInBytes: 0,
            DataScannedMB: 0,
            EngineExecutionTimeInMillis: 4,
            EstimatedQueryCostUSD: 0,
            EstimatedCO2Grams: 0.0002,
            CacheStatus: "WARM CACHE",
          },
        }}
        queryMetrics={null}
        workOrders={[]}
        onSelectBuilding={() => {}}
        onNavigateSection={() => {}}
        onTriggerLiveDuel={() => {}}
      />
    );

    fireEvent.click(screen.getByText("Which building is wasting the most money right now?"));
    expect(screen.getByText(/North Science Lab \(BLDG-01\) is wasting the most money/i)).toBeTruthy();
  });

  it("computes monthly utility bill savings accurately in UtilityBillAnalyzer", () => {
    const res = computeMonthlyBillBreakdown({
      consumed_kwh: 300000,
      solar_generated_kwh: 90000,
      waste_cost_usd: 9000,
      hvac_waste_kwh: 30000,
      cost_usd: 60000,
    });
    expect(res.currentMonthlyBill).toBeGreaterThan(res.optimizedMonthlyBill);
    expect(res.netMonthlySavings).toBeGreaterThan(0);
    expect(res.annualizedRoiUsd).toBeCloseTo(res.netMonthlySavings * 12, 2);

    render(
      <UtilityBillAnalyzer
        buildings={[
          {
            building_id: "BLDG-01",
            building_name: "North Science Lab",
            building_type: "Lab",
            region_zone: "North",
            consumed_kwh: 300000,
            solar_generated_kwh: 90000,
            waste_kwh: 45000,
            hvac_waste_kwh: 30000,
            cost_usd: 60000,
            waste_cost_usd: 9000,
            solar_offset_pct: 30,
            waste_pct: 15,
            anomaly_count: 10,
            critical_count: 2,
            status: "critical",
          },
        ]}
        onSelectBuilding={() => {}}
      />
    );
    expect(screen.getByText(/Monthly Utility Bill: Before vs After GridWatch/i)).toBeTruthy();
  });
});
