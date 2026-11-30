import React, { useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { Maximize2, Minimize2, RotateCcw, Sun, X } from "lucide-react";
import { BuildingSummary, BuildingTelemetryResponse } from "../types";

interface MicrogridScene3DProps {
  buildings: BuildingSummary[];
  selectedBuildingId: string | null;
  buildingDetail: BuildingTelemetryResponse | null;
  onSelectBuilding: (id: string | null) => void;
  onNavigateSection: (id: string) => void;
  heightClass?: string;
}

const STATUS_COLORS: Record<string, string> = {
  optimal: "#059669",
  drift: "#d97706",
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
      <sphereGeometry args={[0.08, 10, 10]} />
      <meshBasicMaterial color={color} />
    </mesh>
  );
};

interface BuildingMeshProps {
  building: BuildingSummary;
  position: [number, number, number];
  isSelected: boolean;
  showSolarFlow: boolean;
  showThermalHeatmap: boolean;
  showPeakLighting: boolean;
  onSelect: (id: string) => void;
}

const BuildingMesh: React.FC<BuildingMeshProps> = ({
  building,
  position,
  isSelected,
  showSolarFlow,
  showThermalHeatmap,
  showPeakLighting,
  onSelect,
}) => {
  const [hovered, setHovered] = useState(false);
  const statusColor = STATUS_COLORS[building.status] || "#059669";
  const monthlyWasteUsd = building.waste_cost_usd / 3.0;

  const height = useMemo(() => {
    return Math.max(1.6, Math.min(5.0, building.consumed_kwh / 170000));
  }, [building.consumed_kwh]);

  const floorBands = useMemo(() => {
    const count = Math.max(2, Math.floor(height / 0.62));
    return Array.from({ length: count }, (_, idx) => 0.45 + idx * 0.58);
  }, [height]);

  const towerColor = isSelected
    ? "#ffffff"
    : hovered
    ? "#f8fafc"
    : "#edece6";

  const emissiveTint = showThermalHeatmap
    ? statusColor
    : showPeakLighting && building.status !== "optimal"
    ? "#f59e0b"
    : "#000000";

  const emissiveStrength = showThermalHeatmap
    ? building.status === "critical"
      ? 0.16
      : building.status === "drift"
      ? 0.09
      : 0.02
    : showPeakLighting && building.status !== "optimal"
    ? 0.12
    : 0.0;

  return (
    <group position={position}>
      {/* Sunlit travertine plaza pad */}
      <mesh receiveShadow position={[0, 0.015, 0]}>
        <boxGeometry args={[2.75, 0.03, 2.75]} />
        <meshStandardMaterial color="#d6dfd9" roughness={0.9} metalness={0.05} />
      </mesh>

      {/* Lush campus trees */}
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

      {/* Selection or thermal perimeter ring */}
      {(isSelected || showThermalHeatmap) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}>
          <ringGeometry args={[1.15, 1.3, 32]} />
          <meshBasicMaterial
            color={isSelected ? "#0f2419" : statusColor}
            transparent
            opacity={isSelected ? 0.9 : 0.65}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Stepped limestone podium */}
      <mesh castShadow receiveShadow position={[0, 0.18, 0]}>
        <boxGeometry args={[1.92, 0.36, 1.92]} />
        <meshStandardMaterial color="#dcdad0" roughness={0.78} metalness={0.1} />
      </mesh>

      {/* Main architectural tower */}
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

      {/* Architectural glass curtain-wall bands */}
      {floorBands.map((y, idx) => (
        <group key={idx} position={[0, 0.36 + y, 0]}>
          <mesh>
            <boxGeometry args={[1.5, 0.16, 1.5]} />
            <meshStandardMaterial
              color={showPeakLighting && building.status === "critical" ? "#b45309" : "#334155"}
              roughness={0.22}
              metalness={0.65}
            />
          </mesh>
        </group>
      ))}

      {/* Rooftop mechanical penthouse & HVAC chiller unit */}
      <mesh castShadow position={[-0.36, 0.36 + height + 0.15, -0.34]}>
        <boxGeometry args={[0.52, 0.3, 0.52]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.6} metalness={0.2} />
      </mesh>
      <mesh castShadow position={[0.38, 0.36 + height + 0.1, -0.36]}>
        <boxGeometry args={[0.36, 0.2, 0.32]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.5} metalness={0.3} />
      </mesh>

      {/* 3-row monocrystalline cobalt-blue solar PV array */}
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
              <span className="text-[#059669]">
                {(building.solar_generated_kwh / 1000).toFixed(1)} MWh solar
              </span>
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

const EnergyFlowBus: React.FC<{ buildings: BuildingSummary[]; visible: boolean }> = ({
  buildings,
  visible,
}) => {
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
      return {
        id: b.building_id,
        points: [start, mid, hubPos],
        start,
        mid,
        color: STATUS_COLORS[b.status] || "#059669",
        phase: (idx * 0.17) % 1,
      };
    });
  }, [buildings]);

  return (
    <group>
      {/* Central Microgrid Solar Inverter Hub */}
      <mesh castShadow receiveShadow position={[0, 0.28, 0]}>
        <cylinderGeometry args={[0.72, 0.86, 0.56, 20]} />
        <meshStandardMaterial color="#0f2419" metalness={0.4} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.58, 0]}>
        <cylinderGeometry args={[0.38, 0.38, 0.06, 20]} />
        <meshBasicMaterial color={visible ? "#f59e0b" : "#94a3b8"} />
      </mesh>

      {routes.map((r) => (
        <group key={r.id}>
          <Line
            points={r.points}
            color={visible ? "#d97706" : "#94a3b8"}
            lineWidth={1.6}
            transparent
            opacity={visible ? 0.5 : 0.25}
          />
          {visible && (
            <EnergyPacket
              start={r.start}
              mid={r.mid}
              end={hubPos}
              color="#f59e0b"
              speed={0.32}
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
  heightClass = "h-[520px]",
}) => {
  const [showSolarFlow, setShowSolarFlow] = useState(true);
  const [showThermalHeatmap, setShowThermalHeatmap] = useState(true);
  const [showPeakLighting, setShowPeakLighting] = useState(false);
  const [expanded, setExpanded] = useState(false);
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

  const handleResetCamera = () => {
    if (controlsRef.current) {
      controlsRef.current.object.position.set(11.5, 9.5, 12.5);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  };

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-[#0f2419]/10 bg-[#e6ede8] shadow-sm transition-[height] duration-300 ${
        expanded ? "h-[700px]" : heightClass
      }`}
    >
      {/* Floating Sunlit Layer Controls */}
      <div className="absolute left-4 top-4 z-10 flex flex-wrap items-center gap-1 rounded-xl border border-[#0f2419]/10 bg-white/90 p-1 shadow-sm backdrop-blur">
        <button
          onClick={() => setShowSolarFlow(!showSolarFlow)}
          className={`flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors duration-150 ${
            showSolarFlow ? "bg-[#0f2419] text-white" : "text-[#526058] hover:text-[#0f2419]"
          }`}
        >
          <Sun className="h-3.5 w-3.5 text-[#f59e0b]" strokeWidth={1.75} />
          Solar flow
        </button>

        <button
          onClick={() => setShowThermalHeatmap(!showThermalHeatmap)}
          className={`h-8 cursor-pointer rounded-lg px-3 text-xs font-medium transition-colors duration-150 ${
            showThermalHeatmap ? "bg-[#0f2419] text-white" : "text-[#526058] hover:text-[#0f2419]"
          }`}
        >
          Waste heatmap
        </button>

        <button
          onClick={() => setShowPeakLighting(!showPeakLighting)}
          className={`h-8 cursor-pointer rounded-lg px-3 text-xs font-medium transition-colors duration-150 ${
            showPeakLighting ? "bg-[#0f2419] text-white" : "text-[#526058] hover:text-[#0f2419]"
          }`}
        >
          Peak tariff
        </button>

        <button
          onClick={handleResetCamera}
          className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs text-[#526058] transition-colors duration-150 hover:bg-[#f7f6f2] hover:text-[#0f2419]"
        >
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
          Reset
        </button>

        <button
          onClick={() => setExpanded(!expanded)}
          className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs text-[#526058] transition-colors duration-150 hover:bg-[#f7f6f2] hover:text-[#0f2419]"
          title={expanded ? "Compact view" : "Expand 3D campus"}
        >
          {expanded ? (
            <Minimize2 className="h-3.5 w-3.5" strokeWidth={1.5} />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.5} />
          )}
        </button>
      </div>

      {/* Click-to-Inspect Facility Drawer */}
      {selectedMeta && (
        <div className="absolute right-4 top-4 z-20 w-80 rounded-2xl border border-[#0f2419]/10 bg-white/95 p-5 shadow-xl backdrop-blur">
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

          <div className="mt-4 grid grid-cols-2 gap-3 border-y border-[#0f2419]/10 py-3.5 text-xs">
            <div>
              <div className="text-[#737d78]">Monthly waste</div>
              <div className="mt-1 font-mono text-base font-semibold text-[#dc2626]">
                ${(selectedMeta.waste_cost_usd / 3.0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </div>
            </div>
            <div>
              <div className="text-[#737d78]">Solar offset</div>
              <div className="mt-1 font-mono text-base font-semibold text-[#059669]">
                {selectedMeta.solar_offset_pct}%
              </div>
            </div>
          </div>

          {buildingDetail && buildingDetail.building_id === selectedMeta.building_id && (
            <div className="mt-3.5 space-y-2 text-xs">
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

          <div className="mt-4 flex gap-2">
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
          <span className="h-2 w-2 rounded-full bg-[#059669]" /> Optimal
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#d97706]" /> Drift
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#dc2626]" /> Critical
        </span>
        <span className="text-[#737d78]">Click any solar facility to inspect</span>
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
        <EnergyFlowBus buildings={buildings} visible={showSolarFlow} />

        {positionedBuildings.map(({ building, position }) => (
          <BuildingMesh
            key={building.building_id}
            building={building}
            position={position}
            isSelected={selectedBuildingId === building.building_id}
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
  );
};
