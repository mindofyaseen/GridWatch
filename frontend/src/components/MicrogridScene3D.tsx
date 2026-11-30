import React, { useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Grid, Html, Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { BuildingSummary } from "../types";

interface MicrogridScene3DProps {
  buildings: BuildingSummary[];
  selectedBuildingId: string | null;
  onSelectBuilding: (id: string | null) => void;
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
  onSelect: (id: string) => void;
}

const BuildingMesh: React.FC<BuildingMeshProps> = ({
  building,
  position,
  isSelected,
  onSelect,
}) => {
  const [hovered, setHovered] = useState(false);
  const beaconRef = useRef<THREE.Mesh>(null);
  const statusColor = STATUS_COLORS[building.status] || "#10b981";

  const height = useMemo(() => {
    const normalized = Math.max(1.2, Math.min(4.6, building.consumed_kwh / 180000));
    return normalized;
  }, [building.consumed_kwh]);

  useFrame(({ clock }) => {
    if (beaconRef.current) {
      const t = clock.getElapsedTime();
      const pulse = building.status === "critical" ? 1 + 0.18 * Math.sin(t * 4.2) : 1 + 0.06 * Math.sin(t * 2);
      beaconRef.current.scale.set(pulse, 1, pulse);
    }
  });

  return (
    <group position={position}>
      {/* Base status ring */}
      <mesh ref={beaconRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[1.05, 1.25, 32]} />
        <meshBasicMaterial
          color={isSelected ? "#38bdf8" : statusColor}
          transparent
          opacity={isSelected ? 0.95 : 0.65}
          side={THREE.DoubleSide}
        />
      </mesh>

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
          roughness={0.32}
          emissive={statusColor}
          emissiveIntensity={isSelected ? 0.28 : building.status === "critical" ? 0.2 : 0.08}
        />
      </mesh>

      {/* Glowing vertical waste indicator strip */}
      <mesh position={[0.77, height / 2, 0]}>
        <boxGeometry args={[0.05, height * 0.88, 0.22]} />
        <meshBasicMaterial color={statusColor} />
      </mesh>

      {/* Rooftop solar PV array */}
      <group position={[0, height + 0.12, 0]} rotation={[0.25, 0, 0]}>
        <mesh>
          <boxGeometry args={[1.25, 0.06, 1.1]} />
          <meshStandardMaterial
            color="#0ea5e9"
            metalness={0.85}
            roughness={0.18}
            emissive="#0284c7"
            emissiveIntensity={0.35}
          />
        </mesh>
      </group>

      {(hovered || isSelected) && (
        <Html position={[0, height + 0.85, 0]} center distanceFactor={14}>
          <div className="pointer-events-none whitespace-nowrap rounded-md border border-slate-700 bg-slate-950/95 px-2.5 py-1.5 text-xs shadow-xl backdrop-blur">
            <div className="font-semibold text-slate-100">{building.building_name}</div>
            <div className="mt-0.5 flex items-center gap-2 font-mono text-[11px]">
              <span style={{ color: statusColor }}>{building.status.toUpperCase()}</span>
              <span className="text-slate-400">Waste: {building.waste_kwh.toLocaleString()} kWh</span>
            </div>
          </div>
        </Html>
      )}
    </group>
  );
};

const EnergyFlowBus: React.FC<{ buildings: BuildingSummary[] }> = ({ buildings }) => {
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
      {/* Central Microgrid Substation Hub */}
      <mesh position={[0, 0.35, 0]}>
        <cylinderGeometry args={[0.75, 0.9, 0.7, 8]} />
        <meshStandardMaterial
          color="#0f172a"
          metalness={0.8}
          roughness={0.2}
          emissive="#06b6d4"
          emissiveIntensity={0.35}
        />
      </mesh>
      {lines.map((line) => (
        <Line
          key={line.id}
          points={line.points}
          color={line.color}
          lineWidth={1.6}
          transparent
          opacity={0.55}
        />
      ))}
    </group>
  );
};

export const MicrogridScene3D: React.FC<MicrogridScene3DProps> = ({
  buildings,
  selectedBuildingId,
  onSelectBuilding,
}) => {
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

  return (
    <div className="relative h-[420px] w-full overflow-hidden rounded-xl border border-slate-800 bg-[#050911]">
      <div className="pointer-events-none absolute left-4 top-3 z-10 flex flex-wrap items-center gap-3">
        <div className="rounded-md border border-slate-800 bg-slate-950/85 px-3 py-1.5 backdrop-blur">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
            3D Microgrid Digital Twin
          </div>
          <div className="text-xs text-slate-400">
            Click any building to query AWS Athena telemetry
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-md border border-slate-800 bg-slate-950/85 px-3 py-1.5 text-xs backdrop-blur">
          <span className="flex items-center gap-1.5 text-emerald-400">
            <span className="h-2 w-2 rounded-full bg-emerald-400" /> Optimal
          </span>
          <span className="flex items-center gap-1.5 text-amber-400">
            <span className="h-2 w-2 rounded-full bg-amber-400" /> Drift
          </span>
          <span className="flex items-center gap-1.5 text-rose-400">
            <span className="h-2 w-2 rounded-full bg-rose-400" /> Critical Waste
          </span>
        </div>
      </div>

      {selectedBuildingId && (
        <button
          onClick={() => onSelectBuilding(null)}
          className="absolute right-4 top-3 z-10 rounded-md border border-cyan-500/40 bg-cyan-950/70 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-900/80"
        >
          Reset to All Buildings
        </button>
      )}

      <Canvas camera={{ position: [11, 10, 12], fov: 42 }}>
        <color attach="background" args={["#050911"]} />
        <ambientLight intensity={0.65} />
        <directionalLight position={[12, 18, 10]} intensity={1.2} color="#e0f2fe" />
        <pointLight position={[0, 6, 0]} intensity={1.5} color="#06b6d4" distance={22} />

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

        <EnergyFlowBus buildings={buildings} />

        {positionedBuildings.map(({ building, position }) => (
          <BuildingMesh
            key={building.building_id}
            building={building}
            position={position}
            isSelected={selectedBuildingId === building.building_id}
            onSelect={(id) => onSelectBuilding(id)}
          />
        ))}

        <OrbitControls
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
