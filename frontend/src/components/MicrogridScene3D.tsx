import React, { useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { Maximize2, Minimize2, RotateCcw, X } from "lucide-react";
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
  optimal: "#4cc38a",
  drift: "#e5a93c",
  critical: "#e5484d",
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
        0.1,
        THREE.MathUtils.lerp(start[2], mid[2], k)
      );
    } else {
      const k = (t - 0.5) * 2;
      ref.current.position.set(
        THREE.MathUtils.lerp(mid[0], end[0], k),
        0.1,
        THREE.MathUtils.lerp(mid[2], end[2], k)
      );
    }
  });

  return (
    <mesh ref={ref}>
      <sphereGeometry args={[0.07, 10, 10]} />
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
  const statusColor = STATUS_COLORS[building.status] || "#4cc38a";
  const monthlyWasteUsd = building.waste_cost_usd / 3.0;

  const height = useMemo(() => {
    return Math.max(1.6, Math.min(5.0, building.consumed_kwh / 170000));
  }, [building.consumed_kwh]);

  const floorBands = useMemo(() => {
    const count = Math.max(2, Math.floor(height / 0.62));
    return Array.from({ length: count }, (_, idx) => 0.45 + idx * 0.58);
  }, [height]);

  const towerColor = isSelected
    ? "#363b45"
    : hovered
    ? "#2c3038"
    : "#202228";

  const emissiveTint = showThermalHeatmap
    ? statusColor
    : showPeakLighting && building.status !== "optimal"
    ? "#e5a93c"
    : "#000000";

  const emissiveStrength = showThermalHeatmap
    ? building.status === "critical"
      ? 0.24
      : building.status === "drift"
      ? 0.14
      : 0.04
    : showPeakLighting && building.status !== "optimal"
    ? 0.14
    : 0.0;

  return (
    <group position={position}>
      {/* Ground architectural plaza pad */}
      <mesh receiveShadow position={[0, 0.015, 0]}>
        <boxGeometry args={[2.7, 0.03, 2.7]} />
        <meshStandardMaterial color="#18181c" roughness={0.92} metalness={0.08} />
      </mesh>

      {/* Muted architectural courtyard trees */}
      {[
        [-1.08, 1.08],
        [1.08, -1.08],
      ].map(([tx, tz], i) => (
        <group key={i} position={[tx, 0.03, tz]}>
          <mesh castShadow position={[0, 0.1, 0]}>
            <cylinderGeometry args={[0.03, 0.04, 0.2, 6]} />
            <meshStandardMaterial color="#3f3f46" roughness={0.9} />
          </mesh>
          <mesh castShadow position={[0, 0.28, 0]}>
            <dodecahedronGeometry args={[0.16, 0]} />
            <meshStandardMaterial color="#27362e" roughness={0.85} />
          </mesh>
        </group>
      ))}

      {/* Selection or thermal perimeter ring */}
      {(isSelected || showThermalHeatmap) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}>
          <ringGeometry args={[1.15, 1.28, 32]} />
          <meshBasicMaterial
            color={isSelected ? "#ededed" : statusColor}
            transparent
            opacity={isSelected ? 0.92 : 0.48}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Stepped podium base */}
      <mesh castShadow receiveShadow position={[0, 0.18, 0]}>
        <boxGeometry args={[1.9, 0.36, 1.9]} />
        <meshStandardMaterial color="#1b1c20" roughness={0.75} metalness={0.22} />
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
          metalness={0.48}
          roughness={0.38}
          emissive={emissiveTint}
          emissiveIntensity={emissiveStrength}
        />
      </mesh>

      {/* Horizontal floor spandrel bands & warm subtle window strips */}
      {floorBands.map((y, idx) => (
        <group key={idx} position={[0, 0.36 + y, 0]}>
          <mesh>
            <boxGeometry args={[1.51, 0.04, 1.51]} />
            <meshStandardMaterial color="#121215" roughness={0.6} metalness={0.3} />
          </mesh>
          <mesh position={[0, 0.14, 0]}>
            <boxGeometry args={[1.49, 0.08, 1.49]} />
            <meshStandardMaterial
              color="#27272a"
              emissive={showPeakLighting ? "#e5a93c" : "#a1a1aa"}
              emissiveIntensity={showPeakLighting ? 0.16 : 0.06}
              roughness={0.2}
              metalness={0.7}
            />
          </mesh>
        </group>
      ))}

      {/* Rooftop mechanical penthouse & HVAC chiller unit */}
      <mesh castShadow position={[-0.36, 0.36 + height + 0.15, -0.34]}>
        <boxGeometry args={[0.52, 0.3, 0.52]} />
        <meshStandardMaterial color="#2a2b30" roughness={0.6} metalness={0.3} />
      </mesh>
      <mesh castShadow position={[0.38, 0.36 + height + 0.1, -0.36]}>
        <boxGeometry args={[0.36, 0.2, 0.32]} />
        <meshStandardMaterial color="#34353c" roughness={0.5} metalness={0.4} />
      </mesh>

      {/* 3-row tilted rooftop solar PV array */}
      {[-0.32, 0.06, 0.44].map((zOff, idx) => (
        <group key={idx} position={[0.1, 0.36 + height + 0.1, zOff]} rotation={[0.38, 0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[1.1, 0.035, 0.28]} />
            <meshStandardMaterial
              color={showSolarFlow ? "#1e3a5f" : "#27272a"}
              metalness={0.82}
              roughness={0.2}
              emissive={showSolarFlow ? "#4cc38a" : "#000000"}
              emissiveIntensity={showSolarFlow ? 0.18 : 0.0}
            />
          </mesh>
        </group>
      ))}

      {(hovered || isSelected) && (
        <Html position={[0, 0.36 + height + 0.85, 0]} center distanceFactor={14}>
          <div className="pointer-events-none whitespace-nowrap rounded-lg border border-white/[0.12] bg-[#141415]/95 px-3 py-2 text-xs shadow-xl">
            <div className="flex items-center gap-2 font-medium text-[#ededed]">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: statusColor }} />
              {building.building_name}
            </div>
            <div className="mt-1 flex items-center gap-3 font-mono text-[11px] text-[#a1a1a6]">
              <span>${monthlyWasteUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo waste</span>
              <span className="text-[#4cc38a]">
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
      {/* Central east-west avenue */}
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[18, 0.9]} />
        <meshStandardMaterial color="#18181b" roughness={0.95} />
      </mesh>
      {/* North-south connector avenues */}
      {[-6.3, -2.1, 2.1, 6.3].map((x) => (
        <mesh key={x} receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[x, 0, 0]}>
          <planeGeometry args={[0.55, 11]} />
          <meshStandardMaterial color="#18181b" roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
};

const EnergyFlowBus: React.FC<{ buildings: BuildingSummary[]; visible: boolean }> = ({
  buildings,
  visible,
}) => {
  const hubPos: [number, number, number] = [0, 0.1, 0];

  const routes = useMemo(() => {
    const cols = 4;
    const spacingX = 4.2;
    const spacingZ = 4.0;
    return buildings.map((b, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = (col - 1.5) * spacingX;
      const z = (row - 1) * spacingZ;
      const start: [number, number, number] = [x, 0.08, z];
      const mid: [number, number, number] = [x, 0.08, 0];
      return {
        id: b.building_id,
        points: [start, mid, hubPos],
        start,
        mid,
        color: STATUS_COLORS[b.status] || "#4cc38a",
        phase: (idx * 0.17) % 1,
      };
    });
  }, [buildings]);

  return (
    <group>
      <mesh castShadow receiveShadow position={[0, 0.28, 0]}>
        <cylinderGeometry args={[0.72, 0.86, 0.56, 16]} />
        <meshStandardMaterial color="#27272c" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.58, 0]}>
        <cylinderGeometry args={[0.36, 0.36, 0.06, 16]} />
        <meshBasicMaterial color={visible ? "#4cc38a" : "#3f3f46"} />
      </mesh>

      {routes.map((r) => (
        <group key={r.id}>
          <Line
            points={r.points}
            color={visible ? r.color : "#27272a"}
            lineWidth={1.2}
            transparent
            opacity={visible ? 0.38 : 0.25}
          />
          {visible && (
            <EnergyPacket
              start={r.start}
              mid={r.mid}
              end={hubPos}
              color="#4cc38a"
              speed={0.28}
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
      className={`relative w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#111113] transition-[height] duration-300 ${
        expanded ? "h-[720px]" : heightClass
      }`}
    >
      {/* Floating Layer Controls */}
      <div className="absolute left-4 top-4 z-10 flex flex-wrap items-center gap-1 rounded-lg border border-white/[0.08] bg-[#19191b]/95 p-1">
        <button
          onClick={() => setShowSolarFlow(!showSolarFlow)}
          className={`h-8 cursor-pointer rounded-md px-3 text-xs font-medium transition-colors duration-150 ${
            showSolarFlow ? "bg-[#232325] text-[#ededed]" : "text-[#85858b] hover:text-[#ededed]"
          }`}
        >
          Solar flow
        </button>

        <button
          onClick={() => setShowThermalHeatmap(!showThermalHeatmap)}
          className={`h-8 cursor-pointer rounded-md px-3 text-xs font-medium transition-colors duration-150 ${
            showThermalHeatmap ? "bg-[#232325] text-[#ededed]" : "text-[#85858b] hover:text-[#ededed]"
          }`}
        >
          Waste heatmap
        </button>

        <button
          onClick={() => setShowPeakLighting(!showPeakLighting)}
          className={`h-8 cursor-pointer rounded-md px-3 text-xs font-medium transition-colors duration-150 ${
            showPeakLighting ? "bg-[#232325] text-[#ededed]" : "text-[#85858b] hover:text-[#ededed]"
          }`}
        >
          Peak tariff
        </button>

        <button
          onClick={handleResetCamera}
          className="flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs text-[#a1a1a6] transition-colors duration-150 hover:bg-[#232325] hover:text-[#ededed]"
        >
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
          Reset
        </button>

        <button
          onClick={() => setExpanded(!expanded)}
          className="flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs text-[#a1a1a6] transition-colors duration-150 hover:bg-[#232325] hover:text-[#ededed]"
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
        <div className="absolute right-4 top-4 z-20 w-80 rounded-xl border border-white/[0.08] bg-[#19191b]/95 p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-mono text-[11px] text-[#85858b]">
                {selectedMeta.building_id} | {selectedMeta.region_zone}
              </div>
              <h4 className="mt-0.5 text-[15px] font-medium text-[#ededed]">
                {selectedMeta.building_name}
              </h4>
              <div className="text-xs text-[#a1a1a6]">{selectedMeta.building_type}</div>
            </div>
            <button
              onClick={() => onSelectBuilding(null)}
              className="cursor-pointer rounded-md p-1 text-[#85858b] hover:bg-[#232325] hover:text-[#ededed]"
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 border-y border-white/[0.08] py-3.5 text-xs">
            <div>
              <div className="text-[#85858b]">Monthly waste</div>
              <div className="mt-1 font-mono text-base font-medium text-[#e5484d]">
                ${(selectedMeta.waste_cost_usd / 3.0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </div>
            </div>
            <div>
              <div className="text-[#85858b]">Solar offset</div>
              <div className="mt-1 font-mono text-base font-medium text-[#4cc38a]">
                {selectedMeta.solar_offset_pct}%
              </div>
            </div>
          </div>

          {buildingDetail && buildingDetail.building_id === selectedMeta.building_id && (
            <div className="mt-3.5 space-y-2 text-xs">
              <div className="font-medium text-[#a1a1a6]">90-day equipment load</div>
              <div className="flex justify-between text-[#85858b]">
                <span>HVAC</span>
                <span className="font-mono text-[#ededed]">
                  {(buildingDetail.equipment_breakdown.hvac_kwh / 1000).toFixed(1)} MWh
                </span>
              </div>
              <div className="flex justify-between text-[#85858b]">
                <span>Chiller</span>
                <span className="font-mono text-[#ededed]">
                  {(buildingDetail.equipment_breakdown.chiller_kwh / 1000).toFixed(1)} MWh
                </span>
              </div>
              <div className="flex justify-between text-[#85858b]">
                <span>EV chargers</span>
                <span className="font-mono text-[#ededed]">
                  {(buildingDetail.equipment_breakdown.ev_charger_kwh / 1000).toFixed(1)} MWh
                </span>
              </div>
            </div>
          )}

          <div className="mt-4 flex gap-2">
            <button
              onClick={() => onNavigateSection("simulator")}
              className="h-9 flex-1 cursor-pointer rounded-lg bg-[#ededed] text-xs font-medium text-[#141415] transition-colors duration-150 hover:bg-white"
            >
              Simulate ROI
            </button>
            <button
              onClick={() => onNavigateSection("actions")}
              className="h-9 flex-1 cursor-pointer rounded-lg border border-white/[0.08] bg-[#232325] text-xs font-medium text-[#ededed] transition-colors duration-150 hover:bg-[#2c2c30]"
            >
              View actions
            </button>
          </div>
        </div>
      )}

      {/* Quiet Legend */}
      <div className="pointer-events-none absolute bottom-4 left-4 z-10 flex items-center gap-4 rounded-lg border border-white/[0.08] bg-[#19191b]/90 px-3 py-1.5 text-xs text-[#a1a1a6]">
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-[#4cc38a]" /> Optimal
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-[#e5a93c]" /> Drift
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-[#e5484d]" /> Critical
        </span>
        <span className="text-[#85858b]">Click any building to inspect</span>
      </div>

      <Canvas shadows camera={{ position: [11.5, 9.5, 12.5], fov: 40 }}>
        <color attach="background" args={[showPeakLighting ? "#161314" : "#111113"]} />
        <fog attach="fog" args={[showPeakLighting ? "#161314" : "#111113", 19, 40]} />

        <hemisphereLight args={["#e4e4e7", "#18181b", 0.58]} />
        <directionalLight
          castShadow
          position={[12, 18, 10]}
          intensity={showPeakLighting ? 1.5 : 1.25}
          color={showPeakLighting ? "#fde68a" : "#f4f4f5"}
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-camera-far={45}
          shadow-camera-left={-14}
          shadow-camera-right={14}
          shadow-camera-top={14}
          shadow-camera-bottom={-14}
        />

        <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
          <planeGeometry args={[60, 60]} />
          <meshStandardMaterial color="#121214" roughness={0.95} metalness={0.05} />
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
