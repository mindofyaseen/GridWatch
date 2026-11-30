import React, { useEffect, useMemo, useRef, useState } from "react";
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
  Pause,
  Play,
  RotateCcw,
  Sun,
  Tag,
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
  optimal: "#10B981",
  drift: "#06B6D4",
  critical: "#EF4444",
};

function computeSolarFactor(hour: number): number {
  if (hour < 6 || hour > 18) return 0;
  return Math.max(0, Math.sin(((hour - 6) / 12) * Math.PI));
}

function getSkyPalette(hour: number): { bg: string; sunColor: string; sunIntensity: number; ambient: number } {
  if (hour >= 6 && hour <= 8) {
    return { bg: "#172036", sunColor: "#FDBA74", sunIntensity: 1.15, ambient: 0.6 };
  }
  if (hour >= 9 && hour <= 16) {
    return { bg: "#0E1A2F", sunColor: "#FEF3C7", sunIntensity: 1.65, ambient: 0.85 };
  }
  if (hour >= 17 && hour <= 19) {
    return { bg: "#1C1E38", sunColor: "#F59E0B", sunIntensity: 1.1, ambient: 0.55 };
  }
  return { bg: "#070D1B", sunColor: "#64748B", sunIntensity: 0.45, ambient: 0.42 };
}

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
        0.13,
        THREE.MathUtils.lerp(start[2], mid[2], k)
      );
    } else {
      const k = (t - 0.5) * 2;
      ref.current.position.set(
        THREE.MathUtils.lerp(mid[0], end[0], k),
        0.13,
        THREE.MathUtils.lerp(mid[2], end[2], k)
      );
    }
  });

  return (
    <mesh ref={ref}>
      <sphereGeometry args={[0.09, 10, 10]} />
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
  showLabels: boolean;
  solarFactor: number;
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
  showLabels,
  solarFactor,
  onSelect,
}) => {
  const [hovered, setHovered] = useState(false);
  const pulseRef = useRef<THREE.Mesh>(null);

  const effectiveStatus = injectedFault
    ? "critical"
    : resolvedOverride
    ? "optimal"
    : building.status;

  const statusColor = STATUS_COLORS[effectiveStatus] || "#10B981";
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
    ? "#7F1D1D"
    : isSelected
    ? "#334155"
    : hovered
    ? "#273549"
    : "#1E293B";

  const emissiveTint = injectedFault
    ? "#EF4444"
    : showThermalHeatmap
    ? statusColor
    : showPeakLighting && effectiveStatus !== "optimal"
    ? "#F59E0B"
    : "#000000";

  const emissiveStrength = injectedFault
    ? 0.45
    : showThermalHeatmap
    ? effectiveStatus === "critical"
      ? 0.24
      : effectiveStatus === "drift"
      ? 0.12
      : 0.05
    : showPeakLighting && effectiveStatus !== "optimal"
    ? 0.2
    : 0.0;

  const panelEmissive = showSolarFlow ? 0.12 + solarFactor * 0.48 : 0.0;

  return (
    <group position={position}>
      <mesh receiveShadow position={[0, 0.015, 0]}>
        <boxGeometry args={[2.75, 0.03, 2.75]} />
        <meshStandardMaterial color="#172033" roughness={0.9} metalness={0.08} />
      </mesh>

      {[
        [-1.08, 1.08],
        [1.08, -1.08],
      ].map(([tx, tz], i) => (
        <group key={i} position={[tx, 0.03, tz]}>
          <mesh castShadow position={[0, 0.11, 0]}>
            <cylinderGeometry args={[0.035, 0.045, 0.22, 6]} />
            <meshStandardMaterial color="#475569" roughness={0.9} />
          </mesh>
          <mesh castShadow position={[0, 0.3, 0]}>
            <dodecahedronGeometry args={[0.18, 0]} />
            <meshStandardMaterial color="#065F46" roughness={0.8} />
          </mesh>
        </group>
      ))}

      {(isSelected || showThermalHeatmap || injectedFault) && (
        <mesh ref={pulseRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}>
          <ringGeometry args={[1.15, 1.32, 32]} />
          <meshBasicMaterial
            color={injectedFault ? "#EF4444" : isSelected ? "#F8FAFC" : statusColor}
            transparent
            opacity={injectedFault ? 0.92 : isSelected ? 0.92 : 0.65}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      <mesh castShadow receiveShadow position={[0, 0.18, 0]}>
        <boxGeometry args={[1.92, 0.36, 1.92]} />
        <meshStandardMaterial color="#1E293B" roughness={0.78} metalness={0.18} />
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
          metalness={0.28}
          roughness={0.38}
          emissive={emissiveTint}
          emissiveIntensity={emissiveStrength}
        />
      </mesh>

      {floorBands.map((y, idx) => (
        <group key={idx} position={[0, 0.36 + y, 0]}>
          <mesh>
            <boxGeometry args={[1.5, 0.14, 1.5]} />
            <meshStandardMaterial
              color={showPeakLighting && effectiveStatus === "critical" ? "#F59E0B" : "#0F172A"}
              emissive={solarFactor === 0 ? "#38BDF8" : showPeakLighting && effectiveStatus === "critical" ? "#F59E0B" : "#000000"}
              emissiveIntensity={solarFactor === 0 ? 0.22 : showPeakLighting && effectiveStatus === "critical" ? 0.35 : 0}
              roughness={0.22}
              metalness={0.7}
            />
          </mesh>
        </group>
      ))}

      <mesh castShadow position={[-0.36, 0.36 + height + 0.15, -0.34]}>
        <boxGeometry args={[0.52, 0.3, 0.52]} />
        <meshStandardMaterial color="#475569" roughness={0.6} metalness={0.25} />
      </mesh>
      <mesh castShadow position={[0.38, 0.36 + height + 0.1, -0.36]}>
        <boxGeometry args={[0.36, 0.2, 0.32]} />
        <meshStandardMaterial color="#64748B" roughness={0.5} metalness={0.3} />
      </mesh>

      {[-0.32, 0.06, 0.44].map((zOff, idx) => (
        <group key={idx} position={[0.1, 0.36 + height + 0.1, zOff]} rotation={[0.38, 0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[1.12, 0.04, 0.29]} />
            <meshStandardMaterial
              color={showSolarFlow ? "#0284C7" : "#334155"}
              metalness={0.82}
              roughness={0.14}
              emissive={showSolarFlow ? "#06B6D4" : "#000000"}
              emissiveIntensity={panelEmissive}
            />
          </mesh>
        </group>
      ))}

      {(hovered || isSelected || showLabels) && (
        <Html position={[0, 0.36 + height + 0.85, 0]} center distanceFactor={14}>
          <div className="pointer-events-none whitespace-nowrap rounded-xl border border-slate-700/80 bg-[#0B1120]/95 px-3 py-1.5 text-xs shadow-xl backdrop-blur">
            <div className="flex items-center gap-2 font-semibold text-slate-100">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: statusColor }} />
              {hovered || isSelected ? building.building_name : building.building_id}
            </div>
            {(hovered || isSelected) && (
              <div className="mt-1 flex items-center gap-3 font-mono text-[11px] text-slate-400">
                <span className="text-[#EF4444]">
                  ${monthlyWasteUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo waste
                </span>
                <span className="text-[#10B981]">{effectiveSolarPct.toFixed(1)}% solar</span>
                <span className="uppercase">{effectiveStatus}</span>
              </div>
            )}
          </div>
        </Html>
      )}
    </group>
  );
};

const SolarCanopyCarport: React.FC<{ solarFactor: number }> = ({ solarFactor }) => {
  return (
    <group position={[0, 0, 6.2]}>
      {/* Asphalt lot pad */}
      <mesh receiveShadow position={[0, 0.015, 0]}>
        <boxGeometry args={[10.5, 0.03, 2.2]} />
        <meshStandardMaterial color="#111827" roughness={0.95} />
      </mesh>
      {[-4.2, -1.4, 1.4, 4.2].map((cx, i) => (
        <group key={i} position={[cx, 0, 0]}>
          <mesh castShadow position={[-0.7, 0.55, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 1.1, 8]} />
            <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh castShadow position={[0.7, 0.55, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 1.1, 8]} />
            <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh castShadow position={[0, 1.15, 0]} rotation={[0.24, 0, 0]}>
            <boxGeometry args={[2.1, 0.05, 1.5]} />
            <meshStandardMaterial
              color="#0369A1"
              metalness={0.8}
              roughness={0.18}
              emissive="#06B6D4"
              emissiveIntensity={0.12 + solarFactor * 0.42}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
};

const CampusRoads: React.FC = () => {
  return (
    <group position={[0, 0.006, 0]}>
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[18.5, 0.95]} />
        <meshStandardMaterial color="#1E293B" roughness={0.92} />
      </mesh>
      {[-6.3, -2.1, 2.1, 6.3].map((x) => (
        <mesh key={x} receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[x, 0, 0]}>
          <planeGeometry args={[0.55, 11.5]} />
          <meshStandardMaterial color="#1E293B" roughness={0.92} />
        </mesh>
      ))}
    </group>
  );
};

const EnergyFlowBus: React.FC<{
  buildings: BuildingSummary[];
  visible: boolean;
  solarFactor: number;
  faultMap: Record<string, FaultScenario>;
  resolvedMap: Record<string, boolean>;
}> = ({ buildings, visible, solarFactor, faultMap, resolvedMap }) => {
  const hubPos: [number, number, number] = [0, 0.12, 0];
  const bessChargeRatio = Math.min(1, 0.32 + solarFactor * 0.65);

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
        status === "critical" ? "#EF4444" : status === "drift" ? "#06B6D4" : "#10B981";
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
        <meshStandardMaterial color="#0F172A" metalness={0.55} roughness={0.32} />
      </mesh>
      <mesh position={[0, 0.62, 0]}>
        <cylinderGeometry args={[0.38, 0.38, 0.06, 20]} />
        <meshBasicMaterial color={visible ? "#10B981" : "#475569"} />
      </mesh>

      {/* BESS Battery Storage Hub Enclosures with Live Charge Bar */}
      {[-0.98, 0.98].map((bx, i) => (
        <group key={i} position={[bx, 0.24, -0.88]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.58, 0.48, 0.38]} />
            <meshStandardMaterial color="#1E293B" metalness={0.6} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.28, 0]}>
            <boxGeometry args={[0.48 * bessChargeRatio, 0.05, 0.14]} />
            <meshBasicMaterial color="#10B981" />
          </mesh>
        </group>
      ))}

      {routes.map((r) => (
        <group key={r.id}>
          <Line
            points={r.points}
            color={visible ? r.color : "#334155"}
            lineWidth={1.8}
            transparent
            opacity={visible ? 0.65 : 0.22}
          />
          {visible && (
            <EnergyPacket
              start={r.start}
              mid={r.mid}
              end={hubPos}
              color={r.color}
              speed={0.22 + solarFactor * 0.28}
              phase={r.phase}
            />
          )}
        </group>
      ))}
    </group>
  );
};

const CameraRig: React.FC<{
  controlsRef: React.RefObject<any>;
  targetCamera: { pos: [number, number, number]; lookAt: [number, number, number] } | null;
  onSettled: () => void;
}> = ({ controlsRef, targetCamera, onSettled }) => {
  const goalPos = useMemo(
    () => (targetCamera ? new THREE.Vector3(...targetCamera.pos) : null),
    [targetCamera]
  );
  const goalLook = useMemo(
    () => (targetCamera ? new THREE.Vector3(...targetCamera.lookAt) : null),
    [targetCamera]
  );

  useFrame((_, delta) => {
    if (!targetCamera || !goalPos || !goalLook || !controlsRef.current) return;
    const alpha = Math.min(1, delta * 5.2);
    controlsRef.current.object.position.lerp(goalPos, alpha);
    controlsRef.current.target.lerp(goalLook, alpha);
    controlsRef.current.update();
    if (controlsRef.current.object.position.distanceTo(goalPos) < 0.08) {
      onSettled();
    }
  });

  return null;
};

export const MicrogridScene3D: React.FC<MicrogridScene3DProps> = ({
  buildings,
  selectedBuildingId,
  buildingDetail,
  onSelectBuilding,
  onNavigateSection,
  heightClass = "h-[560px]",
}) => {
  const [showSolarFlow, setShowSolarFlow] = useState(true);
  const [showThermalHeatmap, setShowThermalHeatmap] = useState(true);
  const [showPeakLighting, setShowPeakLighting] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [timeHour, setTimeHour] = useState<number>(13);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [expanded, setExpanded] = useState(false);
  const [faultMap, setFaultMap] = useState<Record<string, FaultScenario>>({});
  const [resolvedMap, setResolvedMap] = useState<Record<string, boolean>>({});
  const [compareA, setCompareA] = useState<string>("BLDG-01");
  const [compareB, setCompareB] = useState<string>("BLDG-07");
  const [showCompare, setShowCompare] = useState<boolean>(false);
  const [cameraGoal, setCameraGoal] = useState<{
    pos: [number, number, number];
    lookAt: [number, number, number];
  } | null>(null);
  const controlsRef = useRef<any>(null);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setTimeHour((prev) => (prev + 1) % 24);
    }, 850);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const solarFactor = useMemo(() => computeSolarFactor(timeHour), [timeHour]);
  const sky = useMemo(() => getSkyPalette(timeHour), [timeHour]);
  const sunAngle = ((timeHour - 6) / 12) * Math.PI;
  const sunPosition: [number, number, number] = [
    Math.cos(sunAngle) * 20,
    Math.max(2.5, Math.sin(sunAngle) * 20),
    10,
  ];
  const bessSocPct = Math.round(32 + solarFactor * 65);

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
    if (preset === "aerial") {
      setCameraGoal({ pos: [0.1, 18.5, 11.5], lookAt: [0, 0, 0] });
    } else if (preset === "highest" && buildings.length > 0) {
      const highest = [...buildings].sort((a, b) => b.waste_cost_usd - a.waste_cost_usd)[0];
      const idx = buildings.findIndex((b) => b.building_id === highest.building_id);
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      const tx = (col - 1.5) * 4.2;
      const tz = (row - 1) * 4.0;
      onSelectBuilding(highest.building_id);
      setCameraGoal({ pos: [tx + 4.5, 5.2, tz + 5.0], lookAt: [tx, 1.5, tz] });
    } else if (preset === "solar") {
      setCameraGoal({ pos: [-7.5, 7.2, 8.5], lookAt: [0, 1.5, 3.0] });
    } else if (preset === "substation") {
      setCameraGoal({ pos: [3.2, 3.0, 3.8], lookAt: [0, 0.3, -0.3] });
    } else {
      setCameraGoal({ pos: [11.5, 9.5, 12.5], lookAt: [0, 0, 0] });
    }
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
        className={`relative w-full overflow-hidden rounded-2xl border border-slate-800 bg-[#0B1120] shadow-xl transition-[height] duration-300 ${
          expanded ? "h-[700px]" : heightClass
        }`}
      >
        {/* Top-Left Layer & Camera Preset Controls */}
        <div className="absolute left-4 top-4 z-10 flex max-w-[76%] flex-wrap items-center gap-1.5 rounded-xl border border-slate-700/80 bg-[#111827]/92 p-1.5 shadow-lg backdrop-blur">
          <button
            onClick={() => setShowSolarFlow(!showSolarFlow)}
            className={`flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors duration-150 ${
              showSolarFlow ? "bg-[#10B981] text-[#04140D]" : "text-slate-300 hover:text-white"
            }`}
          >
            <Sun className="h-3.5 w-3.5" strokeWidth={2} />
            Solar flow
          </button>

          <button
            onClick={() => setShowThermalHeatmap(!showThermalHeatmap)}
            className={`h-8 cursor-pointer rounded-lg px-2.5 text-xs font-medium transition-colors duration-150 ${
              showThermalHeatmap ? "bg-[#06B6D4] text-[#04140D]" : "text-slate-300 hover:text-white"
            }`}
          >
            Waste glow
          </button>

          <button
            onClick={() => setShowPeakLighting(!showPeakLighting)}
            className={`h-8 cursor-pointer rounded-lg px-2.5 text-xs font-medium transition-colors duration-150 ${
              showPeakLighting ? "bg-[#F59E0B] text-[#04140D]" : "text-slate-300 hover:text-white"
            }`}
          >
            Peak tariff
          </button>

          <button
            onClick={() => setShowLabels(!showLabels)}
            className={`flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition-colors duration-150 ${
              showLabels ? "bg-slate-700 text-white" : "text-slate-300 hover:text-white"
            }`}
          >
            <Tag className="h-3.5 w-3.5" />
            Labels
          </button>

          <span className="mx-0.5 text-slate-700">|</span>

          <Camera className="ml-1 h-3.5 w-3.5 text-slate-400" strokeWidth={1.5} />
          {[
            { id: "aerial" as const, label: "Aerial" },
            { id: "highest" as const, label: "Highest-Waste" },
            { id: "solar" as const, label: "Solar Canopy" },
            { id: "substation" as const, label: "BESS Hub" },
          ].map((cam) => (
            <button
              key={cam.id}
              onClick={() => setCameraPreset(cam.id)}
              className="h-8 cursor-pointer rounded-lg px-2 text-xs text-slate-300 transition-colors duration-150 hover:bg-slate-800 hover:text-white"
            >
              {cam.label}
            </button>
          ))}

          <button
            onClick={() => setCameraPreset("reset")}
            className="flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
            Reset
          </button>

          <button
            onClick={() => setShowCompare(!showCompare)}
            className={`flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium ${
              showCompare ? "bg-[#10B981]/20 text-[#10B981]" : "text-slate-300 hover:bg-slate-800"
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            Compare
          </button>

          <button
            onClick={() => setExpanded(!expanded)}
            className="flex h-8 cursor-pointer items-center rounded-lg px-2 text-xs text-slate-300 hover:bg-slate-800"
          >
            {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Click-to-Inspect Facility & Live Fault Injection Drawer */}
        {selectedMeta && (
          <div className="absolute right-4 top-4 z-20 max-h-[calc(100%-5.5rem)] w-84 overflow-y-auto rounded-2xl border border-slate-700/80 bg-[#111827]/95 p-5 shadow-2xl backdrop-blur sm:w-88">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono text-[11px] text-slate-400">
                  {selectedMeta.building_id} | {selectedMeta.region_zone}
                </div>
                <h4 className="mt-0.5 text-[15px] font-semibold text-white">
                  {selectedMeta.building_name}
                </h4>
                <div className="text-xs text-slate-400">{selectedMeta.building_type}</div>
              </div>
              <button
                onClick={() => onSelectBuilding(null)}
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 border-y border-slate-800 py-3 text-xs">
              <div>
                <div className="text-slate-400">Monthly waste</div>
                <div className="mt-1 font-mono text-base font-semibold text-[#EF4444]">
                  $
                  {(
                    selectedMeta.waste_cost_usd / 3.0 +
                    (activeFault?.extraMonthlyUsd || 0)
                  ).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Solar offset</div>
                <div className="mt-1 font-mono text-base font-semibold text-[#10B981]">
                  {Math.max(
                    0,
                    selectedMeta.solar_offset_pct - (activeFault?.solarPenaltyPct || 0)
                  ).toFixed(1)}
                  %
                </div>
              </div>
            </div>

            <div className="mt-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <AlertTriangle className="h-3.5 w-3.5 text-[#F59E0B]" />
                <span>Inject live fault scenario</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {FAULT_SCENARIOS.map((sc) => (
                  <button
                    key={sc.id}
                    onClick={() => injectFault(sc)}
                    className={`cursor-pointer rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition ${
                      activeFault?.id === sc.id
                        ? "border-[#EF4444] bg-[#EF4444]/15 text-[#FCA5A5]"
                        : "border-slate-700 bg-slate-800/70 text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>
            </div>

            {activeFault && (
              <div className="mt-3 space-y-2 rounded-xl border border-[#EF4444]/35 bg-[#EF4444]/10 p-3 text-xs">
                <div className="font-semibold text-[#FCA5A5]">
                  Engineering Action Plan: {activeFault.label}
                </div>
                <div className="text-slate-300">
                  <span className="font-semibold text-white">Root cause:</span> {activeFault.rootCause}
                </div>
                <div className="text-slate-300">
                  <span className="font-semibold text-white">Immediate action:</span>{" "}
                  {activeFault.immediateAction}
                </div>
                <div className="grid grid-cols-3 gap-1 border-t border-[#EF4444]/20 pt-2 font-mono text-[11px] text-[#FCA5A5]">
                  <div>${(activeFault.extraMonthlyUsd * 12).toLocaleString()}/yr</div>
                  <div>{activeFault.paybackMonths} mo payback</div>
                  <div>{activeFault.extraCo2TonsYr} t CO2</div>
                </div>
                <button
                  onClick={() => resolveFault(selectedMeta.building_id)}
                  className="flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#10B981] text-xs font-semibold text-[#04140D] hover:bg-[#059669]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Resolve fault
                </button>
              </div>
            )}

            {buildingDetail &&
              buildingDetail.building_id === selectedMeta.building_id &&
              !activeFault && (
                <div className="mt-3 space-y-1.5 text-xs">
                  <div className="font-medium text-slate-300">90-day equipment load</div>
                  <div className="flex justify-between text-slate-400">
                    <span>HVAC</span>
                    <span className="font-mono font-medium text-white">
                      {(buildingDetail.equipment_breakdown.hvac_kwh / 1000).toFixed(1)} MWh
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Chiller</span>
                    <span className="font-mono font-medium text-white">
                      {(buildingDetail.equipment_breakdown.chiller_kwh / 1000).toFixed(1)} MWh
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>EV chargers</span>
                    <span className="font-mono font-medium text-white">
                      {(buildingDetail.equipment_breakdown.ev_charger_kwh / 1000).toFixed(1)} MWh
                    </span>
                  </div>
                </div>
              )}

            <div className="mt-3 flex gap-2">
              <button
                onClick={() => onNavigateSection("simulator")}
                className="h-9 flex-1 cursor-pointer rounded-lg bg-[#10B981] text-xs font-semibold text-[#04140D] transition-colors duration-150 hover:bg-[#34D399]"
              >
                Simulate ROI
              </button>
              <button
                onClick={() => onNavigateSection("actions")}
                className="h-9 flex-1 cursor-pointer rounded-lg border border-slate-700 bg-slate-800 text-xs font-medium text-slate-200 transition-colors duration-150 hover:bg-slate-700"
              >
                View actions
              </button>
            </div>
          </div>
        )}

        {/* Bottom 24-Hour Sun-Arc Time Scrubber & Legend */}
        <div className="absolute bottom-4 left-4 right-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700/80 bg-[#111827]/92 px-4 py-2 text-xs text-slate-300 shadow-lg backdrop-blur">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg bg-[#10B981] text-[#04140D] transition hover:bg-[#34D399]"
              title={isPlaying ? "Pause 24h cycle" : "Play 24h sun-arc cycle"}
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
            <div className="flex items-center gap-2">
              <span className="font-mono font-semibold text-white">
                {String(timeHour).padStart(2, "0")}:00
              </span>
              <input
                type="range"
                min={0}
                max={23}
                value={timeHour}
                onChange={(e) => {
                  setIsPlaying(false);
                  setTimeHour(Number(e.target.value));
                }}
                aria-label="24-hour sun arc scrubber"
                className="h-1.5 w-32 cursor-pointer accent-[#F59E0B] sm:w-44"
              />
            </div>
            <span className="hidden font-mono text-[11px] text-[#06B6D4] sm:inline">
              PV {Math.round(solarFactor * 100)}% | BESS {bessSocPct}%
            </span>
          </div>

          <div className="pointer-events-none flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#10B981]" /> Solar surplus
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#06B6D4]" /> Balanced grid
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#EF4444]" /> Active waste / fault
            </span>
          </div>
        </div>

        <Canvas shadows camera={{ position: [11.5, 9.5, 12.5], fov: 40 }}>
          <color attach="background" args={[sky.bg]} />
          <fog attach="fog" args={[sky.bg, 22, 48]} />

          <hemisphereLight args={["#94A3B8", "#0B1120", sky.ambient]} />
          <directionalLight
            castShadow
            position={sunPosition}
            intensity={sky.sunIntensity}
            color={sky.sunColor}
            shadow-mapSize-width={1024}
            shadow-mapSize-height={1024}
            shadow-camera-far={55}
            shadow-camera-left={-16}
            shadow-camera-right={16}
            shadow-camera-top={16}
            shadow-camera-bottom={-16}
          />

          {solarFactor > 0.02 && (
            <mesh position={sunPosition}>
              <sphereGeometry args={[0.9, 16, 16]} />
              <meshBasicMaterial color="#F59E0B" />
            </mesh>
          )}

          <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
            <planeGeometry args={[60, 60]} />
            <meshStandardMaterial color="#0F172A" roughness={0.95} metalness={0.05} />
          </mesh>

          <CampusRoads />
          <SolarCanopyCarport solarFactor={solarFactor} />
          <EnergyFlowBus
            buildings={buildings}
            visible={showSolarFlow}
            solarFactor={solarFactor}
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
              showLabels={showLabels}
              solarFactor={solarFactor}
              onSelect={(id) => onSelectBuilding(id)}
            />
          ))}

          <CameraRig
            controlsRef={controlsRef}
            targetCamera={cameraGoal}
            onSettled={() => setCameraGoal(null)}
          />

          <OrbitControls
            ref={controlsRef}
            enableDamping
            dampingFactor={0.07}
            maxPolarAngle={Math.PI / 2.2}
            minDistance={7}
            maxDistance={26}
          />
        </Canvas>
      </div>

      {/* Side-by-Side Building Comparison Drawer */}
      {showCompare && bldgA && bldgB && (
        <div className="solar-card rounded-2xl p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <ArrowLeftRight className="h-4 w-4 text-[#10B981]" />
              <span>Side-by-side building comparison</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={compareA}
                onChange={(e) => setCompareA(e.target.value)}
                className="h-8 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-slate-200"
              >
                {buildings.map((b) => (
                  <option key={b.building_id} value={b.building_id}>
                    {b.building_name}
                  </option>
                ))}
              </select>
              <span className="text-slate-500">vs</span>
              <select
                value={compareB}
                onChange={(e) => setCompareB(e.target.value)}
                className="h-8 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-slate-200"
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
              <div
                key={b.building_id}
                className="rounded-xl border border-slate-800 bg-[#0B1120] p-4 text-xs"
              >
                <div className="font-semibold text-white">
                  {b.building_name} ({b.building_id})
                </div>
                <div className="mt-2 grid grid-cols-2 gap-3 font-mono">
                  <div>
                    <div className="text-slate-400">Intensity</div>
                    <div className="font-semibold text-white">
                      {(b.consumed_kwh / 8500).toFixed(1)} kWh/sqm
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Solar offset</div>
                    <div className="font-semibold text-[#10B981]">{b.solar_offset_pct}%</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Monthly waste</div>
                    <div className="font-semibold text-[#EF4444]">
                      ${(b.waste_cost_usd / 3.0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Anomalies</div>
                    <div className="font-semibold text-white">{b.anomaly_count.toLocaleString()}</div>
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
