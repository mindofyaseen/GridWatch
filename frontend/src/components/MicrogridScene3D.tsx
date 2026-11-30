import React, { useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import {
  AlertTriangle,
  ArrowLeftRight,
  Camera,
  CheckCircle2,
  Maximize2,
  Minimize2,
  RotateCcw,
  Sun,
  X,
} from "lucide-react";
import { BuildingSummary, BuildingTelemetryResponse } from "../types";

interface MicrogridScene3DProps {
  buildings: BuildingSummary[];
  selectedBuildingId: string | null;
  buildingDetail: BuildingTelemetryResponse | null;
  onSelectBuilding: (id: string | null) => void;
  onNavigateSection: (id: string) => void;
  heightClass?: string;
}

interface FaultScenario {
  id: string;
  label: string;
  extraMonthlyUsd: number;
  solarPenaltyPct: number;
  extraCo2TonsYr: number;
  rootCause: string;
  immediateAction: string;
  paybackMonths: number;
}

const FAULT_SCENARIOS: FaultScenario[] = [
  {
    id: "hvac_stuck",
    label: "After-Hours HVAC Stuck ON",
    extraMonthlyUsd: 4800,
    solarPenaltyPct: 0,
    extraCo2TonsYr: 18.4,
    rootCause: "BMS occupancy schedule override left AHU fans and dampers at 100% overnight.",
    immediateAction: "Enforce 19:00 setback schedule and enable CO2 demand-controlled ventilation.",
    paybackMonths: 2.1,
  },
  {
    id: "inverter_curtailment",
    label: "Solar Inverter Curtailment",
    extraMonthlyUsd: 3100,
    solarPenaltyPct: 38,
    extraCo2TonsYr: 14.2,
    rootCause: "String inverter DC combiner fault and MPPT export limiter throttling PV output.",
    immediateAction: "Inspect DC combiner fuses, clean PV array and reset inverter export curve.",
    paybackMonths: 1.5,
  },
  {
    id: "chiller_drift",
    label: "Chiller COP Efficiency Drift",
    extraMonthlyUsd: 3950,
    solarPenaltyPct: 0,
    extraCo2TonsYr: 15.8,
    rootCause: "Condenser tube fouling increased compressor lift and cooling draw by 27%.",
    immediateAction: "Schedule condenser tube brushing and raise chilled-water supply reset setpoint.",
    paybackMonths: 3.0,
  },
  {
    id: "peak_spike",
    label: "Peak-Tariff Demand Spike",
    extraMonthlyUsd: 5200,
    solarPenaltyPct: 0,
    extraCo2TonsYr: 11.6,
    rootCause: "Unstaggered EV fast-chargers and HVAC ramp overlapped 17:00 to 20:00 peak tariff.",
    immediateAction: "Pre-cool thermal zones at 15:00 and enable dynamic EV charger load shedding.",
    paybackMonths: 1.2,
  },
];

const STATUS_COLORS: Record<string, string> = {
  optimal: "#059669",
  drift: "#0284c7",
  critical: "#dc2626",
};

interface EnergyPacketProps {
  start: [number, number, number];
  mid: [number, number, number];
  end: [number, number, number];
  color: string;
  speed: number;
  phase: number;
}

const EnergyPacket: React.FC<EnergyPacketProps> = ({
  start,
  mid,
  end,
  color,
  speed,
  phase,
}) => {
  const ref = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = (clock.getElapsedTime() * speed + phase) % 1;
    if (t < 0.5) {
      const k = t * 2;
      ref.current.position.set(
        THREE.MathUtils.lerp(start[0], mid[0], k),
        0.12,
        THREE.MathUtils.lerp(start[2], mid[2], k)
      );
    } else {
      const k = (t - 0.5) * 2;
      ref.current.position.set(
        THREE.MathUtils.lerp(mid[0], end[0], k),
        0.12,
        THREE.MathUtils.lerp(mid[2], end[2], k)
      );
    }
  });

  return (
    <mesh ref={ref}>
      <sphereGeometry args={[0.085, 10, 10]} />
      <meshBasicMaterial color={color} />
    </mesh>
  );
};

interface BuildingMeshProps {
  building: BuildingSummary;
  position: [number, number, number];
  isSelected: boolean;
  injectedFault: FaultScenario | null;
  resolvedOverride: boolean;
  showSolarFlow: boolean;
  showThermalHeatmap: boolean;
  showPeakLighting: boolean;
  onSelect: (id: string) => void;
}

const BuildingMesh: React.FC<BuildingMeshProps> = ({
  building,
  position,
  isSelected,
  injectedFault,
  resolvedOverride,
  showSolarFlow,
  showThermalHeatmap,
  showPeakLighting,
  onSelect,
}) => {
  const [hovered, setHovered] = useState(false);
  const pulseRef = useRef<THREE.Mesh>(null);

  const effectiveStatus = injectedFault
    ? "critical"
    : resolvedOverride
    ? "optimal"
    : building.status;

  const statusColor = STATUS_COLORS[effectiveStatus] || "#059669";
  const monthlyWasteUsd =
    building.waste_cost_usd / 3.0 + (injectedFault ? injectedFault.extraMonthlyUsd : 0);
  const effectiveSolarPct = Math.max(
    0,
    building.solar_offset_pct - (injectedFault ? injectedFault.solarPenaltyPct : 0)
  );

  const height = useMemo(() => {
    return Math.max(1.6, Math.min(5.0, building.consumed_kwh / 170000));
  }, [building.consumed_kwh]);

  const floorBands = useMemo(() => {
    const count = Math.max(2, Math.floor(height / 0.62));
    return Array.from({ length: count }, (_, idx) => 0.45 + idx * 0.58);
  }, [height]);

  useFrame(({ clock }) => {
    if (pulseRef.current) {
      if (injectedFault) {
        const s = 1.0 + 0.16 * Math.sin(clock.getElapsedTime() * 5.0);
        pulseRef.current.scale.set(s, 1, s);
      } else {
        pulseRef.current.scale.set(1, 1, 1);
      }
    }
  });

  const towerColor = injectedFault
    ? "#fee2e2"
    : isSelected
    ? "#ffffff"
    : hovered
    ? "#f8fafc"
    : "#edece6";

  const emissiveTint = injectedFault
    ? "#dc2626"
    : showThermalHeatmap
    ? statusColor
    : showPeakLighting && effectiveStatus !== "optimal"
    ? "#f59e0b"
    : "#000000";

  const emissiveStrength = injectedFault
    ? 0.35
    : showThermalHeatmap
    ? effectiveStatus === "critical"
      ? 0.16
      : effectiveStatus === "drift"
      ? 0.08
      : 0.02
    : showPeakLighting && effectiveStatus !== "optimal"
    ? 0.12
    : 0.0;

  return (
    <group position={position}>
      <mesh receiveShadow position={[0, 0.015, 0]}>
        <boxGeometry args={[2.75, 0.03, 2.75]} />
        <meshStandardMaterial color="#d6dfd9" roughness={0.9} metalness={0.05} />
      </mesh>

      {[
        [-1.08, 1.08],
        [1.08, -1.08],
      ].map(([tx, tz], i) => (
        <group key={i} position={[tx, 0.03, tz]}>
          <mesh castShadow position={[0, 0.11, 0]}>
            <cylinderGeometry args={[0.035, 0.045, 0.22, 6]} />
            <meshStandardMaterial color="#78716c" roughness={0.9} />
          </mesh>
          <mesh castShadow position={[0, 0.3, 0]}>
            <dodecahedronGeometry args={[0.18, 0]} />
            <meshStandardMaterial color="#2f6f4e" roughness={0.8} />
          </mesh>
        </group>
      ))}

      {(isSelected || showThermalHeatmap || injectedFault) && (
        <mesh ref={pulseRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}>
          <ringGeometry args={[1.15, 1.32, 32]} />
          <meshBasicMaterial
            color={injectedFault ? "#dc2626" : isSelected ? "#0f2419" : statusColor}
            transparent
            opacity={injectedFault ? 0.92 : isSelected ? 0.9 : 0.65}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      <mesh castShadow receiveShadow position={[0, 0.18, 0]}>
        <boxGeometry args={[1.92, 0.36, 1.92]} />
        <meshStandardMaterial color="#dcdad0" roughness={0.78} metalness={0.1} />
      </mesh>

      <mesh
        castShadow
        receiveShadow
        position={[0, 0.36 + height / 2, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(building.building_id);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "auto";
        }}
      >
        <boxGeometry args={[1.48, height, 1.48]} />
        <meshStandardMaterial
          color={towerColor}
          metalness={0.18}
          roughness={0.42}
          emissive={emissiveTint}
          emissiveIntensity={emissiveStrength}
        />
      </mesh>

      {floorBands.map((y, idx) => (
        <group key={idx} position={[0, 0.36 + y, 0]}>
          <mesh>
            <boxGeometry args={[1.5, 0.16, 1.5]} />
            <meshStandardMaterial
              color={showPeakLighting && effectiveStatus === "critical" ? "#b45309" : "#334155"}
              roughness={0.22}
              metalness={0.65}
            />
          </mesh>
        </group>
      ))}

      <mesh castShadow position={[-0.36, 0.36 + height + 0.15, -0.34]}>
        <boxGeometry args={[0.52, 0.3, 0.52]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.6} metalness={0.2} />
      </mesh>
      <mesh castShadow position={[0.38, 0.36 + height + 0.1, -0.36]}>
        <boxGeometry args={[0.36, 0.2, 0.32]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.5} metalness={0.3} />
      </mesh>

      {[-0.32, 0.06, 0.44].map((zOff, idx) => (
        <group key={idx} position={[0.1, 0.36 + height + 0.1, zOff]} rotation={[0.38, 0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[1.12, 0.04, 0.29]} />
            <meshStandardMaterial
              color={showSolarFlow ? "#1d4ed8" : "#475569"}
              metalness={0.78}
              roughness={0.15}
              emissive={showSolarFlow ? "#0284c7" : "#000000"}
              emissiveIntensity={showSolarFlow ? 0.22 : 0.0}
            />
          </mesh>
        </group>
      ))}

      {(hovered || isSelected) && (
        <Html position={[0, 0.36 + height + 0.85, 0]} center distanceFactor={14}>
          <div className="pointer-events-none whitespace-nowrap rounded-xl border border-[#0f2419]/15 bg-white/95 px-3.5 py-2 text-xs shadow-lg backdrop-blur">
            <div className="flex items-center gap-2 font-semibold text-[#0f2419]">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: statusColor }} />
              {building.building_name}
            </div>
            <div className="mt-1 flex items-center gap-3 font-mono text-[11px] text-[#526058]">
              <span className="text-[#dc2626]">
                ${monthlyWasteUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo waste
              </span>
              <span className="text-[#059669]">{effectiveSolarPct.toFixed(1)}% solar</span>
              <span className="uppercase">{effectiveStatus}</span>
            </div>
          </div>
        </Html>
      )}
    </group>
  );
};

const CampusRoads: React.FC = () => {
  return (
    <group position={[0, 0.005, 0]}>
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[18, 0.95]} />
        <meshStandardMaterial color="#cbd5ce" roughness={0.95} />
      </mesh>
      {[-6.3, -2.1, 2.1, 6.3].map((x) => (
        <mesh key={x} receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[x, 0, 0]}>
          <planeGeometry args={[0.55, 11]} />
          <meshStandardMaterial color="#cbd5ce" roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
};

const EnergyFlowBus: React.FC<{
  buildings: BuildingSummary[];
  visible: boolean;
  faultMap: Record<string, FaultScenario>;
  resolvedMap: Record<string, boolean>;
}> = ({ buildings, visible, faultMap, resolvedMap }) => {
  const hubPos: [number, number, number] = [0, 0.12, 0];

  const routes = useMemo(() => {
    const cols = 4;
    const spacingX = 4.2;
    const spacingZ = 4.0;
    return buildings.map((b, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = (col - 1.5) * spacingX;
      const z = (row - 1) * spacingZ;
      const start: [number, number, number] = [x, 0.09, z];
      const mid: [number, number, number] = [x, 0.09, 0];
      const status = faultMap[b.building_id]
        ? "critical"
        : resolvedMap[b.building_id]
        ? "optimal"
        : b.status;
      const flowColor =
        status === "critical" ? "#dc2626" : status === "drift" ? "#0284c7" : "#059669";
      return {
        id: b.building_id,
        points: [start, mid, hubPos],
        start,
        mid,
        color: flowColor,
        phase: (idx * 0.17) % 1,
      };
    });
  }, [buildings, faultMap, resolvedMap]);

  return (
    <group>
      {/* Central Solar Substation */}
      <mesh castShadow receiveShadow position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.72, 0.88, 0.6, 20]} />
        <meshStandardMaterial color="#0f2419" metalness={0.4} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.62, 0]}>
        <cylinderGeometry args={[0.38, 0.38, 0.06, 20]} />
        <meshBasicMaterial color={visible ? "#10b981" : "#94a3b8"} />
      </mesh>

      {/* Adjacent Battery Storage Hub Enclosures */}
      {[-0.95, 0.95].map((bx, i) => (
        <mesh key={i} castShadow receiveShadow position={[bx, 0.22, -0.85]}>
          <boxGeometry args={[0.55, 0.44, 0.36]} />
          <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.35} />
        </mesh>
      ))}

      {routes.map((r) => (
        <group key={r.id}>
          <Line
            points={r.points}
            color={visible ? r.color : "#94a3b8"}
            lineWidth={1.8}
            transparent
            opacity={visible ? 0.6 : 0.22}
          />
          {visible && (
            <EnergyPacket
              start={r.start}
              mid={r.mid}
              end={hubPos}
              color={r.color}
              speed={0.34}
              phase={r.phase}
            />
          )}
        </group>
      ))}
    </group>
  );
};

export const MicrogridScene3D: React.FC<MicrogridScene3DProps> = ({
  buildings,
  selectedBuildingId,
  buildingDetail,
  onSelectBuilding,
  onNavigateSection,
  heightClass = "h-[540px]",
}) => {
  const [showSolarFlow, setShowSolarFlow] = useState(true);
  const [showThermalHeatmap, setShowThermalHeatmap] = useState(true);
  const [showPeakLighting, setShowPeakLighting] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [faultMap, setFaultMap] = useState<Record<string, FaultScenario>>({});
  const [resolvedMap, setResolvedMap] = useState<Record<string, boolean>>({});
  const [compareA, setCompareA] = useState<string>("BLDG-01");
  const [compareB, setCompareB] = useState<string>("BLDG-07");
  const [showCompare, setShowCompare] = useState<boolean>(false);
  const controlsRef = useRef<any>(null);

  const positionedBuildings = useMemo(() => {
    const cols = 4;
    const spacingX = 4.2;
    const spacingZ = 4.0;
    return buildings.map((b, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = (col - 1.5) * spacingX;
      const z = (row - 1) * spacingZ;
      return { building: b, position: [x, 0, z] as [number, number, number] };
    });
  }, [buildings]);

  const selectedMeta = buildings.find((b) => b.building_id === selectedBuildingId) || null;
  const activeFault = selectedMeta ? faultMap[selectedMeta.building_id] || null : null;

  const setCameraPreset = (preset: "aerial" | "highest" | "solar" | "substation" | "reset") => {
    if (!controlsRef.current) return;
    if (preset === "aerial") {
      controlsRef.current.object.position.set(0.1, 18.5, 11.5);
      controlsRef.current.target.set(0, 0, 0);
    } else if (preset === "highest" && buildings.length > 0) {
      const highest = [...buildings].sort((a, b) => b.waste_cost_usd - a.waste_cost_usd)[0];
      const idx = buildings.findIndex((b) => b.building_id === highest.building_id);
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      const tx = (col - 1.5) * 4.2;
      const tz = (row - 1) * 4.0;
      onSelectBuilding(highest.building_id);
      controlsRef.current.object.position.set(tx + 4.5, 5.2, tz + 5.0);
      controlsRef.current.target.set(tx, 1.5, tz);
    } else if (preset === "solar") {
      controlsRef.current.object.position.set(-7.5, 7.2, 6.5);
      controlsRef.current.target.set(-2.0, 2.2, 0);
    } else if (preset === "substation") {
      controlsRef.current.object.position.set(3.2, 3.0, 3.8);
      controlsRef.current.target.set(0, 0.3, -0.3);
    } else {
      controlsRef.current.object.position.set(11.5, 9.5, 12.5);
      controlsRef.current.target.set(0, 0, 0);
    }
    controlsRef.current.update();
  };

  const injectFault = (scenario: FaultScenario) => {
    const targetId = selectedMeta?.building_id || buildings[0]?.building_id;
    if (!targetId) return;
    if (!selectedMeta) {
      onSelectBuilding(targetId);
    }
    setResolvedMap((prev) => ({ ...prev, [targetId]: false }));
    setFaultMap((prev) => ({ ...prev, [targetId]: scenario }));
  };

  const resolveFault = (targetId: string) => {
    setFaultMap((prev) => {
      const next = { ...prev };
      delete next[targetId];
      return next;
    });
    setResolvedMap((prev) => ({ ...prev, [targetId]: true }));
  };

  const bldgA = buildings.find((b) => b.building_id === compareA);
  const bldgB = buildings.find((b) => b.building_id === compareB);

  return (
    <div className="space-y-4">
      <div
        className={`relative w-full overflow-hidden rounded-2xl border border-[#0f2419]/10 bg-[#e6ede8] shadow-sm transition-[height] duration-300 ${
          expanded ? "h-[700px]" : heightClass
        }`}
      >
        {/* Top-Left Layer & Camera Preset Controls */}
        <div className="absolute left-4 top-4 z-10 flex max-w-[78%] flex-wrap items-center gap-1.5 rounded-xl border border-[#0f2419]/10 bg-white/92 p-1.5 shadow-sm backdrop-blur">
          <button
            onClick={() => setShowSolarFlow(!showSolarFlow)}
            className={`flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors duration-150 ${
              showSolarFlow ? "bg-[#0f2419] text-white" : "text-[#526058] hover:text-[#0f2419]"
            }`}
          >
            <Sun className="h-3.5 w-3.5 text-[#f59e0b]" strokeWidth={1.75} />
            Solar flow
          </button>

          <button
            onClick={() => setShowThermalHeatmap(!showThermalHeatmap)}
            className={`h-8 cursor-pointer rounded-lg px-2.5 text-xs font-medium transition-colors duration-150 ${
              showThermalHeatmap ? "bg-[#0f2419] text-white" : "text-[#526058] hover:text-[#0f2419]"
            }`}
          >
            Waste heatmap
          </button>

          <button
            onClick={() => setShowPeakLighting(!showPeakLighting)}
            className={`h-8 cursor-pointer rounded-lg px-2.5 text-xs font-medium transition-colors duration-150 ${
              showPeakLighting ? "bg-[#0f2419] text-white" : "text-[#526058] hover:text-[#0f2419]"
            }`}
          >
            Peak tariff
          </button>

          <span className="mx-0.5 text-[#0f2419]/20">|</span>

          <Camera className="ml-1 h-3.5 w-3.5 text-[#737d78]" strokeWidth={1.5} />
          {[
            { id: "aerial" as const, label: "Aerial" },
            { id: "highest" as const, label: "Highest-Waste" },
            { id: "solar" as const, label: "Solar Array" },
            { id: "substation" as const, label: "Substation Hub" },
          ].map((cam) => (
            <button
              key={cam.id}
              onClick={() => setCameraPreset(cam.id)}
              className="h-8 cursor-pointer rounded-lg px-2 text-xs text-[#526058] transition-colors duration-150 hover:bg-[#f7f6f2] hover:text-[#0f2419]"
            >
              {cam.label}
            </button>
          ))}

          <button
            onClick={() => setCameraPreset("reset")}
            className="flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs text-[#526058] hover:bg-[#f7f6f2] hover:text-[#0f2419]"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
            Reset
          </button>

          <button
            onClick={() => setShowCompare(!showCompare)}
            className={`flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium ${
              showCompare ? "bg-[#ecfdf5] text-[#059669]" : "text-[#526058] hover:bg-[#f7f6f2]"
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            Compare
          </button>

          <button
            onClick={() => setExpanded(!expanded)}
            className="flex h-8 cursor-pointer items-center rounded-lg px-2 text-xs text-[#526058] hover:bg-[#f7f6f2]"
          >
            {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Click-to-Inspect Facility & Live Fault Injection Drawer */}
        {selectedMeta && (
          <div className="absolute right-4 top-4 z-20 max-h-[calc(100%-2rem)] w-84 overflow-y-auto rounded-2xl border border-[#0f2419]/10 bg-white/95 p-5 shadow-xl backdrop-blur sm:w-88">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono text-[11px] text-[#737d78]">
                  {selectedMeta.building_id} | {selectedMeta.region_zone}
                </div>
                <h4 className="mt-0.5 text-[15px] font-semibold text-[#0f2419]">
                  {selectedMeta.building_name}
                </h4>
                <div className="text-xs text-[#526058]">{selectedMeta.building_type}</div>
              </div>
              <button
                onClick={() => onSelectBuilding(null)}
                className="cursor-pointer rounded-lg p-1 text-[#737d78] hover:bg-[#f7f6f2] hover:text-[#0f2419]"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 border-y border-[#0f2419]/10 py-3 text-xs">
              <div>
                <div className="text-[#737d78]">Monthly waste</div>
                <div className="mt-1 font-mono text-base font-semibold text-[#dc2626]">
                  ${(selectedMeta.waste_cost_usd / 3.0 + (activeFault?.extraMonthlyUsd || 0)).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </div>
              </div>
              <div>
                <div className="text-[#737d78]">Solar offset</div>
                <div className="mt-1 font-mono text-base font-semibold text-[#059669]">
                  {Math.max(0, selectedMeta.solar_offset_pct - (activeFault?.solarPenaltyPct || 0)).toFixed(1)}%
                </div>
              </div>
            </div>

            {/* Interactive Inject Live Fault Business Simulator */}
            <div className="mt-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0f2419]">
                <AlertTriangle className="h-3.5 w-3.5 text-[#d97706]" />
                <span>Inject live fault scenario</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {FAULT_SCENARIOS.map((sc) => (
                  <button
                    key={sc.id}
                    onClick={() => injectFault(sc)}
                    className={`cursor-pointer rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition ${
                      activeFault?.id === sc.id
                        ? "border-[#dc2626] bg-[#fef2f2] text-[#991b1b]"
                        : "border-[#0f2419]/10 bg-[#f7f6f2] text-[#374151] hover:bg-[#efece5]"
                    }`}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>
            </div>

            {activeFault && (
              <div className="mt-3 space-y-2 rounded-xl border border-[#dc2626]/25 bg-[#fef2f2] p-3 text-xs">
                <div className="font-semibold text-[#991b1b]">
                  Engineering Action Plan: {activeFault.label}
                </div>
                <div className="text-[#7f1d1d]">
                  <span className="font-semibold">Root cause:</span> {activeFault.rootCause}
                </div>
                <div className="text-[#7f1d1d]">
                  <span className="font-semibold">Immediate action:</span> {activeFault.immediateAction}
                </div>
                <div className="grid grid-cols-3 gap-1 border-t border-[#dc2626]/15 pt-2 font-mono text-[11px] text-[#991b1b]">
                  <div>${(activeFault.extraMonthlyUsd * 12).toLocaleString()}/yr</div>
                  <div>{activeFault.paybackMonths} mo payback</div>
                  <div>{activeFault.extraCo2TonsYr} t CO2</div>
                </div>
                <button
                  onClick={() => resolveFault(selectedMeta.building_id)}
                  className="flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#059669] text-xs font-semibold text-white hover:bg-[#047857]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Resolve fault
                </button>
              </div>
            )}

            {buildingDetail && buildingDetail.building_id === selectedMeta.building_id && !activeFault && (
              <div className="mt-3 space-y-1.5 text-xs">
                <div className="font-medium text-[#374151]">90-day equipment load</div>
                <div className="flex justify-between text-[#526058]">
                  <span>HVAC</span>
                  <span className="font-mono font-medium text-[#0f2419]">
                    {(buildingDetail.equipment_breakdown.hvac_kwh / 1000).toFixed(1)} MWh
                  </span>
                </div>
                <div className="flex justify-between text-[#526058]">
                  <span>Chiller</span>
                  <span className="font-mono font-medium text-[#0f2419]">
                    {(buildingDetail.equipment_breakdown.chiller_kwh / 1000).toFixed(1)} MWh
                  </span>
                </div>
                <div className="flex justify-between text-[#526058]">
                  <span>EV chargers</span>
                  <span className="font-mono font-medium text-[#0f2419]">
                    {(buildingDetail.equipment_breakdown.ev_charger_kwh / 1000).toFixed(1)} MWh
                  </span>
                </div>
              </div>
            )}

            <div className="mt-3 flex gap-2">
              <button
                onClick={() => onNavigateSection("simulator")}
                className="h-9 flex-1 cursor-pointer rounded-lg bg-[#0f2419] text-xs font-medium text-white transition-colors duration-150 hover:bg-[#1a3a29]"
              >
                Simulate ROI
              </button>
              <button
                onClick={() => onNavigateSection("actions")}
                className="h-9 flex-1 cursor-pointer rounded-lg border border-[#0f2419]/15 bg-[#f7f6f2] text-xs font-medium text-[#0f2419] transition-colors duration-150 hover:bg-[#efece5]"
              >
                View actions
              </button>
            </div>
          </div>
        )}

        {/* Bottom Legend */}
        <div className="pointer-events-none absolute bottom-4 left-4 z-10 flex items-center gap-4 rounded-xl border border-[#0f2419]/10 bg-white/90 px-3.5 py-1.5 text-xs text-[#526058] shadow-sm backdrop-blur">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#059669]" /> Solar surplus
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#0284c7]" /> Balanced grid
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#dc2626]" /> Active waste / fault
          </span>
        </div>

        <Canvas shadows camera={{ position: [11.5, 9.5, 12.5], fov: 40 }}>
          <color attach="background" args={[showPeakLighting ? "#f3e8d8" : "#e6ede8"]} />
          <fog attach="fog" args={[showPeakLighting ? "#f3e8d8" : "#e6ede8", 22, 46]} />

          <hemisphereLight args={["#ffffff", "#cbd5ce", 0.85]} />
          <directionalLight
            castShadow
            position={[14, 22, 12]}
            intensity={showPeakLighting ? 1.8 : 1.55}
            color={showPeakLighting ? "#fed7aa" : "#fffbeb"}
            shadow-mapSize-width={1024}
            shadow-mapSize-height={1024}
            shadow-camera-far={50}
            shadow-camera-left={-15}
            shadow-camera-right={15}
            shadow-camera-top={15}
            shadow-camera-bottom={-15}
          />

          <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
            <planeGeometry args={[60, 60]} />
            <meshStandardMaterial color="#dfe7e1" roughness={0.95} metalness={0.02} />
          </mesh>

          <CampusRoads />
          <EnergyFlowBus
            buildings={buildings}
            visible={showSolarFlow}
            faultMap={faultMap}
            resolvedMap={resolvedMap}
          />

          {positionedBuildings.map(({ building, position }) => (
            <BuildingMesh
              key={building.building_id}
              building={building}
              position={position}
              isSelected={selectedBuildingId === building.building_id}
              injectedFault={faultMap[building.building_id] || null}
              resolvedOverride={Boolean(resolvedMap[building.building_id])}
              showSolarFlow={showSolarFlow}
              showThermalHeatmap={showThermalHeatmap}
              showPeakLighting={showPeakLighting}
              onSelect={(id) => onSelectBuilding(id)}
            />
          ))}

          <OrbitControls
            ref={controlsRef}
            enableDamping
            dampingFactor={0.07}
            maxPolarAngle={Math.PI / 2.2}
            minDistance={7}
            maxDistance={25}
          />
        </Canvas>
      </div>

      {/* Side-by-Side Building Comparison Drawer */}
      {showCompare && bldgA && bldgB && (
        <div className="solar-card rounded-2xl p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0f2419]">
              <ArrowLeftRight className="h-4 w-4 text-[#059669]" />
              <span>Side-by-side building comparison</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={compareA}
                onChange={(e) => setCompareA(e.target.value)}
                className="h-8 rounded-lg border border-[#0f2419]/15 bg-[#f7f6f2] px-2.5 text-[#0f2419]"
              >
                {buildings.map((b) => (
                  <option key={b.building_id} value={b.building_id}>
                    {b.building_name}
                  </option>
                ))}
              </select>
              <span className="text-[#737d78]">vs</span>
              <select
                value={compareB}
                onChange={(e) => setCompareB(e.target.value)}
                className="h-8 rounded-lg border border-[#0f2419]/15 bg-[#f7f6f2] px-2.5 text-[#0f2419]"
              >
                {buildings.map((b) => (
                  <option key={b.building_id} value={b.building_id}>
                    {b.building_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[bldgA, bldgB].map((b) => (
              <div key={b.building_id} className="rounded-xl border border-[#0f2419]/10 bg-[#f7f6f2] p-4 text-xs">
                <div className="font-semibold text-[#0f2419]">
                  {b.building_name} ({b.building_id})
                </div>
                <div className="mt-2 grid grid-cols-2 gap-3 font-mono">
                  <div>
                    <div className="text-[#737d78]">Intensity</div>
                    <div className="font-semibold text-[#0f2419]">
                      {(b.consumed_kwh / 8500).toFixed(1)} kWh/sqm
                    </div>
                  </div>
                  <div>
                    <div className="text-[#737d78]">Solar offset</div>
                    <div className="font-semibold text-[#059669]">{b.solar_offset_pct}%</div>
                  </div>
                  <div>
                    <div className="text-[#737d78]">Monthly waste</div>
                    <div className="font-semibold text-[#dc2626]">
                      ${(b.waste_cost_usd / 3.0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#737d78]">Anomalies</div>
                    <div className="font-semibold text-[#0f2419]">{b.anomaly_count.toLocaleString()}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
