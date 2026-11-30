import React, { useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Grid, Html, Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { Flame, RotateCcw, Sun, X, Zap } from "lucide-react";
import { BuildingSummary, BuildingTelemetryResponse } from "../types";

interface MicrogridScene3DProps {
  buildings: BuildingSummary[];
  selectedBuildingId: string | null;
  buildingDetail: BuildingTelemetryResponse | null;
  onSelectBuilding: (id: string | null) => void;
  onNavigateTab: (tab: "overview" | "twin" | "simulator" | "actions") => void;
}

const STATUS_COLORS: Record<string, string> = {
  optimal: "#10b981",
  drift: "#f59e0b",
  critical: "#ef4444",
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
  const beaconRef = useRef<THREE.Mesh>(null);
  const statusColor = STATUS_COLORS[building.status] || "#10b981";
  const monthlyWasteUsd = building.waste_cost_usd / 3.0;

  const height = useMemo(() => {
    return Math.max(1.2, Math.min(4.8, building.consumed_kwh / 180000));
  }, [building.consumed_kwh]);

  useFrame(({ clock }) => {
    if (beaconRef.current) {
      const t = clock.getElapsedTime();
      const pulse =
        building.status === "critical"
          ? 1 + 0.2 * Math.sin(t * 4.2)
          : 1 + 0.06 * Math.sin(t * 2);
      beaconRef.current.scale.set(pulse, 1, pulse);
    }
  });

  const bodyEmissive = showThermalHeatmap
    ? statusColor
    : showPeakLighting && building.status !== "optimal"
    ? "#f59e0b"
    : statusColor;

  const bodyEmissiveIntensity = showThermalHeatmap
    ? building.status === "critical"
      ? 0.42
      : building.status === "drift"
      ? 0.25
      : 0.1
    : isSelected
    ? 0.3
    : 0.08;

  return (
    <group position={position}>
      {/* Thermal waste heatmap ring */}
      {showThermalHeatmap && (
        <mesh ref={beaconRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <ringGeometry args={[1.05, 1.32, 32]} />
          <meshBasicMaterial
            color={isSelected ? "#38bdf8" : statusColor}
            transparent
            opacity={isSelected ? 0.95 : 0.7}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Main building tower */}
      <mesh
        position={[0, height / 2, 0]}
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
        <boxGeometry args={[1.5, height, 1.5]} />
        <meshStandardMaterial
          color={isSelected ? "#1e3a5f" : hovered ? "#1a2942" : "#111b2e"}
          metalness={0.65}
          roughness={0.3}
          emissive={bodyEmissive}
          emissiveIntensity={bodyEmissiveIntensity}
        />
      </mesh>

      {/* Peak tariff & waste strip */}
      <mesh position={[0.77, height / 2, 0]}>
        <boxGeometry args={[0.06, height * 0.88, 0.24]} />
        <meshBasicMaterial
          color={showPeakLighting && building.status === "critical" ? "#fb923c" : statusColor}
        />
      </mesh>

      {/* Rooftop solar PV array */}
      <group position={[0, height + 0.12, 0]} rotation={[0.25, 0, 0]}>
        <mesh>
          <boxGeometry args={[1.25, 0.06, 1.1]} />
          <meshStandardMaterial
            color={showSolarFlow ? "#0ea5e9" : "#1e293b"}
            metalness={0.85}
            roughness={0.18}
            emissive={showSolarFlow ? "#0284c7" : "#000000"}
            emissiveIntensity={showSolarFlow ? 0.5 : 0.0}
          />
        </mesh>
      </group>

      {(hovered || isSelected) && (
        <Html position={[0, height + 0.9, 0]} center distanceFactor={14}>
          <div className="pointer-events-none whitespace-nowrap rounded-lg border border-slate-700 bg-slate-950/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
            <div className="font-semibold text-white">{building.building_name}</div>
            <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 font-mono text-[11px]">
              <span className="text-rose-300">
                Waste: ${monthlyWasteUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo
              </span>
              <span className="text-emerald-400">
                Solar: {(building.solar_generated_kwh / 1000).toFixed(1)} MWh
              </span>
              <span style={{ color: statusColor }}>Status: {building.status.toUpperCase()}</span>
              <span className="text-slate-400">{building.region_zone}</span>
            </div>
          </div>
        </Html>
      )}
    </group>
  );
};

const EnergyFlowBus: React.FC<{ buildings: BuildingSummary[]; visible: boolean }> = ({
  buildings,
  visible,
}) => {
  const hubPos: [number, number, number] = [0, 0.15, 0];

  const lines = useMemo(() => {
    const cols = 4;
    const spacingX = 4.2;
    const spacingZ = 4.0;
    return buildings.map((b, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = (col - 1.5) * spacingX;
      const z = (row - 1) * spacingZ;
      const color = STATUS_COLORS[b.status] || "#38bdf8";
      return {
        id: b.building_id,
        points: [
          [x, 0.08, z] as [number, number, number],
          [x, 0.08, 0] as [number, number, number],
          hubPos,
        ],
        color,
      };
    });
  }, [buildings]);

  return (
    <group>
      <mesh position={[0, 0.35, 0]}>
        <cylinderGeometry args={[0.75, 0.9, 0.7, 8]} />
        <meshStandardMaterial
          color="#0f172a"
          metalness={0.8}
          roughness={0.2}
          emissive="#06b6d4"
          emissiveIntensity={visible ? 0.45 : 0.1}
        />
      </mesh>
      {visible &&
        lines.map((line) => (
          <Line
            key={line.id}
            points={line.points}
            color={line.color}
            lineWidth={1.8}
            transparent
            opacity={0.65}
          />
        ))}
    </group>
  );
};

export const MicrogridScene3D: React.FC<MicrogridScene3DProps> = ({
  buildings,
  selectedBuildingId,
  buildingDetail,
  onSelectBuilding,
  onNavigateTab,
}) => {
  const [showSolarFlow, setShowSolarFlow] = useState(true);
  const [showThermalHeatmap, setShowThermalHeatmap] = useState(true);
  const [showPeakLighting, setShowPeakLighting] = useState(false);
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
      controlsRef.current.object.position.set(11, 10, 12);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  };

  return (
    <div className="relative h-[540px] w-full overflow-hidden rounded-xl border border-slate-800 bg-[#050911]">
      {/* Top-Left Layer Toggles */}
      <div className="absolute left-4 top-3 z-10 flex flex-wrap items-center gap-2">
        <button
          onClick={() => setShowSolarFlow(!showSolarFlow)}
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium backdrop-blur transition ${
            showSolarFlow
              ? "border-cyan-500/50 bg-cyan-950/80 text-cyan-200"
              : "border-slate-700 bg-slate-950/80 text-slate-400"
          }`}
        >
          <Sun className="h-3.5 w-3.5" />
          Solar Energy Flow
        </button>

        <button
          onClick={() => setShowThermalHeatmap(!showThermalHeatmap)}
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium backdrop-blur transition ${
            showThermalHeatmap
              ? "border-rose-500/50 bg-rose-950/80 text-rose-200"
              : "border-slate-700 bg-slate-950/80 text-slate-400"
          }`}
        >
          <Flame className="h-3.5 w-3.5" />
          Thermal Waste Heatmap
        </button>

        <button
          onClick={() => setShowPeakLighting(!showPeakLighting)}
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium backdrop-blur transition ${
            showPeakLighting
              ? "border-amber-500/50 bg-amber-950/80 text-amber-200"
              : "border-slate-700 bg-slate-950/80 text-slate-400"
          }`}
        >
          <Zap className="h-3.5 w-3.5" />
          Peak Tariff Lighting
        </button>

        <button
          onClick={handleResetCamera}
          className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950/85 px-2.5 py-1.5 text-xs font-medium text-slate-200 backdrop-blur transition hover:border-cyan-500/50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Camera
        </button>
      </div>

      {/* Click-to-Inspect Building Drawer */}
      {selectedMeta && (
        <div className="absolute right-4 top-3 z-20 w-80 rounded-xl border border-slate-700 bg-slate-950/95 p-4 shadow-2xl backdrop-blur">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-mono text-[10px] uppercase text-cyan-400">
                {selectedMeta.building_id} | {selectedMeta.region_zone}
              </div>
              <h4 className="text-sm font-bold text-white">{selectedMeta.building_name}</h4>
              <div className="text-xs text-slate-400">{selectedMeta.building_type}</div>
            </div>
            <button
              onClick={() => onSelectBuilding(null)}
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2">
              <div className="text-[10px] text-slate-400">Monthly Waste</div>
              <div className="font-mono font-bold text-rose-300">
                ${(selectedMeta.waste_cost_usd / 3.0).toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2">
              <div className="text-[10px] text-slate-400">Solar Offset</div>
              <div className="font-mono font-bold text-emerald-400">
                {selectedMeta.solar_offset_pct}%
              </div>
            </div>
          </div>

          {buildingDetail && buildingDetail.building_id === selectedMeta.building_id && (
            <div className="mt-3 space-y-1.5 rounded-lg border border-slate-800 bg-slate-900/50 p-2.5 text-[11px]">
              <div className="font-semibold text-slate-200">Equipment Load (90d)</div>
              <div className="flex justify-between text-slate-400">
                <span>HVAC</span>
                <span className="font-mono text-slate-200">
                  {(buildingDetail.equipment_breakdown.hvac_kwh / 1000).toFixed(1)} MWh
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Chiller</span>
                <span className="font-mono text-slate-200">
                  {(buildingDetail.equipment_breakdown.chiller_kwh / 1000).toFixed(1)} MWh
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>EV Chargers</span>
                <span className="font-mono text-slate-200">
                  {(buildingDetail.equipment_breakdown.ev_charger_kwh / 1000).toFixed(1)} MWh
                </span>
              </div>
            </div>
          )}

          <div className="mt-3 flex gap-2">
            <button
              onClick={() => onNavigateTab("simulator")}
              className="flex-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25"
            >
              Simulate ROI
            </button>
            <button
              onClick={() => onNavigateTab("actions")}
              className="flex-1 rounded-lg border border-amber-500/40 bg-amber-500/15 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/25"
            >
              View Actions
            </button>
          </div>
        </div>
      )}

      {/* Bottom Legend */}
      <div className="pointer-events-none absolute bottom-3 left-4 z-10 flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-950/85 px-3 py-1.5 text-xs backdrop-blur">
        <span className="flex items-center gap-1.5 text-emerald-400">
          <span className="h-2 w-2 rounded-full bg-emerald-400" /> Optimal
        </span>
        <span className="flex items-center gap-1.5 text-amber-400">
          <span className="h-2 w-2 rounded-full bg-amber-400" /> Drift
        </span>
        <span className="flex items-center gap-1.5 text-rose-400">
          <span className="h-2 w-2 rounded-full bg-rose-400" /> Critical Waste
        </span>
        <span className="text-slate-500">| Drag to orbit, scroll to zoom</span>
      </div>

      <Canvas camera={{ position: [11, 10, 12], fov: 42 }}>
        <color attach="background" args={[showPeakLighting ? "#0b0812" : "#050911"]} />
        <ambientLight intensity={showPeakLighting ? 0.55 : 0.7} />
        <directionalLight
          position={[12, 18, 10]}
          intensity={showPeakLighting ? 1.45 : 1.2}
          color={showPeakLighting ? "#fed7aa" : "#e0f2fe"}
        />
        <pointLight
          position={[0, 6, 0]}
          intensity={1.5}
          color={showPeakLighting ? "#f59e0b" : "#06b6d4"}
          distance={24}
        />

        <Grid
          position={[0, 0, 0]}
          args={[30, 30]}
          cellSize={1}
          cellThickness={0.5}
          cellColor="#132238"
          sectionSize={4}
          sectionThickness={1}
          sectionColor="#1e3a5f"
          fadeDistance={28}
        />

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
          maxPolarAngle={Math.PI / 2.15}
          minDistance={7}
          maxDistance={26}
        />
      </Canvas>
    </div>
  );
};
