"use client";

import React, { useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Html, Grid, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { Machine, usePlantStore } from "@/stores/plantStore";
import { PIPE_SEGMENTS, SCENE_MANIFEST, SceneMachineManifest, ZONE_BOUNDS } from "@/scene/sceneManifest";

const STATE_COLOR: Record<string, string> = {
  RUNNING: "#10b981",
  STOPPED: "#94a3b8",
  WARNING: "#f59e0b",
  FAULT: "#ef4444",
  MAINTENANCE: "#06b6d4",
  COMMUNICATION_LOST: "#64748b",
};

function MachineMesh({
  manifest,
  machine,
  selected,
  onSelect,
}: {
  manifest: SceneMachineManifest;
  machine?: Machine;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const rotorRef = useRef<THREE.Mesh>(null);
  const state = machine?.state || "STOPPED";
  const color = STATE_COLOR[state] || "#94a3b8";
  const isRunning = state === "RUNNING";
  const levelPct = machine?.metrics?.level_pct ?? 45;

  useFrame((_, delta) => {
    if (rotorRef.current && isRunning) {
      rotorRef.current.rotation.z += delta * 6.0;
    }
  });

  const renderBody = () => {
    switch (manifest.kind) {
      case "tank": {
        const fillH = Math.max(0.12, (levelPct / 100) * 2.15);
        const isCIP = manifest.machine_id === "M-501";
        return (
          <group>
            {/* 4 stainless support legs */}
            {[
              [-0.65, 0.25, -0.65],
              [0.65, 0.25, -0.65],
              [-0.65, 0.25, 0.65],
              [0.65, 0.25, 0.65],
            ].map((p, i) => (
              <mesh key={i} position={p as [number, number, number]} castShadow>
                <cylinderGeometry args={[0.08, 0.08, 0.4, 10]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
              </mesh>
            ))}
            {/* Brushed stainless outer shell (cutaway glass effect) */}
            <mesh position={[0, 1.5, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.96, 0.96, 2.35, 32]} />
              <meshStandardMaterial
                color="#cbd5e1"
                metalness={0.75}
                roughness={0.22}
                transparent
                opacity={0.42}
              />
            </mesh>
            {/* Stainless top & bottom rings */}
            <mesh position={[0, 2.66, 0]}>
              <torusGeometry args={[0.96, 0.05, 12, 32]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.2} />
            </mesh>
            <mesh position={[0, 0.34, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.97, 0.97, 0.12, 32]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.25} />
            </mesh>
            {/* Live milk / CIP liquid column */}
            <mesh position={[0, 0.38 + fillH / 2, 0]}>
              <cylinderGeometry args={[0.86, 0.86, fillH, 28]} />
              <meshStandardMaterial
                color={isCIP ? "#38bdf8" : "#ffffff"}
                emissive={isCIP ? "#0284c7" : "#e2e8f0"}
                emissiveIntensity={isCIP ? 0.35 : 0.25}
                roughness={0.15}
              />
            </mesh>
            {/* Dome cap + top manway hatch */}
            <mesh position={[0, 2.68, 0]} castShadow>
              <sphereGeometry args={[0.96, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.22} />
            </mesh>
            <mesh position={[0.35, 3.35, 0.2]}>
              <cylinderGeometry args={[0.2, 0.2, 0.14, 16]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.2} />
            </mesh>
          </group>
        );
      }

      case "pump":
        return (
          <group>
            {/* Industrial blue motor housing */}
            <mesh position={[-0.25, 0.62, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.42, 0.42, 0.95, 24]} />
              <meshStandardMaterial color="#0284c7" metalness={0.65} roughness={0.28} />
            </mesh>
            {/* Stainless volute casing */}
            <mesh position={[0.42, 0.62, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.48, 0.48, 0.32, 24]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.18} />
            </mesh>
            {/* Spinning impeller face */}
            <mesh ref={rotorRef} position={[0.6, 0.62, 0]} rotation={[0, Math.PI / 2, 0]}>
              <torusGeometry args={[0.28, 0.08, 12, 24]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={isRunning ? 0.9 : 0.15} />
            </mesh>
            {/* Discharge pipe stub */}
            <mesh position={[0.42, 1.15, 0]}>
              <cylinderGeometry args={[0.12, 0.12, 0.5, 14]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
            </mesh>
          </group>
        );

      case "filter":
        return (
          <group>
            {/* Twin stainless filter housings */}
            {[-0.38, 0.38].map((x, idx) => (
              <group key={idx} position={[x, 0, 0]}>
                <mesh position={[0, 0.95, 0]} castShadow>
                  <cylinderGeometry args={[0.28, 0.28, 1.5, 20]} />
                  <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.2} />
                </mesh>
                <mesh position={[0, 1.78, 0]}>
                  <cylinderGeometry args={[0.31, 0.31, 0.14, 20]} />
                  <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.25} />
                </mesh>
              </group>
            ))}
            {/* Pressure gauge dial */}
            <mesh position={[0, 1.95, 0.25]}>
              <cylinderGeometry args={[0.16, 0.16, 0.08, 16]} />
              <meshStandardMaterial color="#f8fafc" emissive="#38bdf8" emissiveIntensity={0.2} />
            </mesh>
          </group>
        );

      case "phe":
      case "cooler": {
        const isCooler = manifest.kind === "cooler";
        return (
          <group>
            {/* Heavy end frames */}
            {[-0.65, 0.65].map((x, i) => (
              <RoundedBox key={i} args={[0.14, 1.75, 1.25]} radius={0.03} position={[x, 0.95, 0]} castShadow>
                <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.25} />
              </RoundedBox>
            ))}
            {/* Corrugated thermal plates */}
            {[-0.42, -0.25, -0.08, 0.08, 0.25, 0.42].map((x, idx) => (
              <mesh key={idx} position={[x, 0.95, 0]} castShadow>
                <boxGeometry args={[0.07, 1.52, 1.08]} />
                <meshStandardMaterial
                  color={isCooler ? "#38bdf8" : "#fb923c"}
                  metalness={0.6}
                  roughness={0.25}
                  emissive={isCooler ? "#0284c7" : "#ea580c"}
                  emissiveIntensity={isRunning ? 0.2 : 0.05}
                />
              </mesh>
            ))}
            {/* Tie rods */}
            {[0.4, 1.5].map((y, i) => (
              <mesh key={i} position={[0, y, 0.56]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.04, 0.04, 1.45, 10]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
              </mesh>
            ))}
          </group>
        );
      }

      case "homogenizer":
        return (
          <group>
            <RoundedBox args={[1.55, 1.35, 1.25]} radius={0.08} position={[0, 0.72, 0]} castShadow>
              <meshStandardMaterial color="#f1f5f9" metalness={0.55} roughness={0.28} />
            </RoundedBox>
            {/* 3 high-pressure stainless plungers */}
            {[-0.4, 0, 0.4].map((x, i) => (
              <mesh key={i} position={[x, 0.75, 0.68]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.14, 0.14, 0.25, 16]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.15} />
              </mesh>
            ))}
            {/* Top pressure manifold */}
            <mesh position={[0, 1.52, 0]}>
              <boxGeometry args={[1.1, 0.22, 0.5]} />
              <meshStandardMaterial color="#0284c7" metalness={0.6} roughness={0.3} />
            </mesh>
          </group>
        );

      case "holding":
        return (
          <group>
            {/* Support stanchions */}
            {[-0.7, 0.7].map((x, i) => (
              <mesh key={i} position={[x, 0.9, 0]}>
                <boxGeometry args={[0.1, 1.65, 0.2]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.25} />
              </mesh>
            ))}
            {/* 4-pass gleaming stainless serpentine tubes */}
            {[0.38, 0.78, 1.18, 1.58].map((y, i) => (
              <mesh key={i} position={[0, y, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.13, 0.13, 1.85, 18]} />
                <meshStandardMaterial color="#f8fafc" metalness={0.88} roughness={0.15} />
              </mesh>
            ))}
          </group>
        );

      case "valve":
        return (
          <group>
            {/* Stainless 3-way valve body */}
            <mesh position={[0, 0.6, 0]} castShadow>
              <cylinderGeometry args={[0.32, 0.32, 0.55, 18]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.88} roughness={0.18} />
            </mesh>
            {/* Pneumatic actuator */}
            <mesh position={[0, 1.25, 0]} castShadow>
              <cylinderGeometry args={[0.42, 0.42, 0.65, 20]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.4} metalness={0.5} roughness={0.3} />
            </mesh>
          </group>
        );

      case "filler":
      case "packager": {
        const isFiller = manifest.kind === "filler";
        return (
          <group>
            {/* Stainless base cabinet */}
            <RoundedBox args={[2.0, 0.9, 1.35]} radius={0.05} position={[0, 0.5, 0]} castShadow>
              <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.25} />
            </RoundedBox>
            {/* Safety glass upper enclosure */}
            <RoundedBox args={[1.9, 0.85, 1.25]} radius={0.04} position={[0, 1.38, 0]}>
              <meshStandardMaterial color="#bae6fd" transparent opacity={0.32} metalness={0.2} roughness={0.1} />
            </RoundedBox>
            {/* Accent top trim */}
            <mesh position={[0, 1.85, 0]}>
              <boxGeometry args={[1.95, 0.12, 1.3]} />
              <meshStandardMaterial color={isFiller ? "#a855f7" : "#6366f1"} emissive={color} emissiveIntensity={0.2} />
            </mesh>
            {/* Bottles or cases inside */}
            {[-0.5, 0, 0.5].map((x, i) => (
              <mesh key={i} position={[x, 1.15, 0]}>
                {isFiller ? <cylinderGeometry args={[0.1, 0.1, 0.38, 12]} /> : <boxGeometry args={[0.32, 0.28, 0.32]} />}
                <meshStandardMaterial color={isFiller ? "#ffffff" : "#d97706"} />
              </mesh>
            ))}
          </group>
        );
      }

      default:
        return (
          <group>
            <RoundedBox args={[1.25, 1.35, 1.15]} radius={0.08} position={[0, 0.72, 0]} castShadow>
              <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.24} />
            </RoundedBox>
            <mesh position={[0, 1.55, 0]}>
              <cylinderGeometry args={[0.18, 0.18, 0.35, 14]} />
              <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.5} />
            </mesh>
          </group>
        );
    }
  };

  return (
    <group
      position={manifest.position}
      scale={manifest.scale}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(manifest.machine_id);
      }}
      onPointerOver={() => {
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "auto";
      }}
    >
      {/* Concrete/Steel Base Plinth */}
      <mesh position={[0, 0.07, 0]} receiveShadow>
        <boxGeometry args={[2.2, 0.14, 2.2]} />
        <meshStandardMaterial
          color={selected ? "#0ea5e9" : "#334155"}
          emissive={selected ? "#0284c7" : "#000000"}
          emissiveIntensity={selected ? 0.6 : 0}
          metalness={0.4}
          roughness={0.6}
        />
      </mesh>

      {renderBody()}

      {/* Floating Status Beacon */}
      <mesh position={[0, 3.25, 0]}>
        <sphereGeometry args={[0.17, 16, 16]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.4} />
      </mesh>

      {/* Crisp Machine Label */}
      <Html position={[0, 3.7, 0]} center distanceFactor={18} style={{ pointerEvents: "none" }}>
        <div
          className={`px-2 py-0.5 rounded text-[10px] font-mono tracking-wider whitespace-nowrap border backdrop-blur-md shadow-lg ${
            selected
              ? "bg-sky-500/30 border-sky-300 text-white font-bold"
              : "bg-slate-950/85 border-slate-600/80 text-slate-100"
          }`}
        >
          <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5" style={{ backgroundColor: color }} />
          {manifest.machine_id}
        </div>
      </Html>
    </group>
  );
}

function Pipe({
  id,
  from,
  to,
  flow,
  type,
  selected,
  onSelect,
}: {
  id: string;
  from: [number, number, number];
  to: [number, number, number];
  flow: number;
  type: "PRODUCT" | "CIP" | "RETURN";
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const { pos, quat, len } = useMemo(() => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const dir = b.clone().sub(a);
    const length = dir.length();
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return { pos: mid, quat: q, len: length };
  }, [from, to]);

  const active = flow > 0.5;
  const baseColor = selected
    ? "#ffffff"
    : type === "CIP"
    ? active
      ? "#38bdf8"
      : "#475569"
    : type === "RETURN"
    ? active
      ? "#f59e0b"
      : "#64748b"
    : active
    ? "#10b981"
    : "#475569";

  return (
    <mesh
      position={pos}
      quaternion={quat}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(id);
      }}
      onPointerOver={() => {
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "auto";
      }}
    >
      <cylinderGeometry args={[selected ? 0.12 : 0.09, selected ? 0.12 : 0.09, len, 12]} />
      <meshStandardMaterial
        color={baseColor}
        emissive={selected ? "#38bdf8" : active ? baseColor : "#000000"}
        emissiveIntensity={selected ? 0.85 : active ? 0.65 : 0}
        metalness={0.65}
        roughness={0.22}
      />
    </mesh>
  );
}

export function PlantTwinCanvas() {
  const machines = usePlantStore((s) => s.machines);
  const routes = usePlantStore((s) => s.routes);
  const selectedMachineId = usePlantStore((s) => s.selectedMachineId);
  const selectedPart = usePlantStore((s) => s.selectedPart);
  const setSelectedMachineId = usePlantStore((s) => s.setSelectedMachineId);
  const setSelectedPart = usePlantStore((s) => s.setSelectedPart);
  const visibleZones = usePlantStore((s) => s.visibleZones);
  const toggleZone = usePlantStore((s) => s.toggleZone);
  const [camPreset, setCamPreset] = useState<[number, number, number]>([0, 20, 26]);

  const machineMap = useMemo(() => {
    const m: Record<string, Machine> = {};
    machines.forEach((item) => (m[item.id] = item));
    return m;
  }, [machines]);

  return (
    <div className="relative w-full h-[640px] rounded-xl border border-slate-700/80 bg-[#0d1526] overflow-hidden shadow-2xl">
      {/* Top HUD Overlay */}
      <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex flex-wrap gap-1.5 pointer-events-auto">
          {Object.entries(ZONE_BOUNDS).map(([zid, z]) => (
            <button
              key={zid}
              onClick={() => toggleZone(zid)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-mono border transition ${
                visibleZones[zid]
                  ? "bg-slate-900/90 border-slate-600 text-slate-100"
                  : "bg-slate-950/60 border-slate-800/50 text-slate-500"
              }`}
            >
              <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ backgroundColor: z.color }} />
              {zid}
            </button>
          ))}
        </div>

        <div className="flex gap-1.5 pointer-events-auto">
          {[
            { label: "OVERVIEW", pos: [0, 20, 26] as [number, number, number] },
            { label: "TOP", pos: [0, 32, 0.1] as [number, number, number] },
            { label: "PROCESSING", pos: [-1, 10, 11] as [number, number, number] },
          ].map((p) => (
            <button
              key={p.label}
              onClick={() => setCamPreset(p.pos)}
              className="px-2.5 py-1 rounded-md text-[11px] font-mono bg-slate-900/90 border border-slate-600 text-slate-200 hover:text-white hover:border-sky-400 transition"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <Canvas shadows camera={{ position: camPreset, fov: 45 }}>
        <color attach="background" args={["#0d1526"]} />
        <fog attach="fog" args={["#0d1526", 38, 85]} />

        {/* Bright studio + industrial lighting so stainless steel & colors pop */}
        <hemisphereLight args={["#e0f2fe", "#1e293b", 1.1]} />
        <directionalLight position={[14, 26, 16]} intensity={2.2} color="#ffffff" castShadow />
        <directionalLight position={[-16, 18, -12]} intensity={1.1} color="#bae6fd" />
        <pointLight position={[0, 12, 2]} intensity={0.8} color="#f8fafc" />

        <Grid
          args={[55, 35]}
          cellSize={1}
          cellThickness={0.5}
          cellColor="#1e293b"
          sectionSize={5}
          sectionThickness={1}
          sectionColor="#334155"
          fadeDistance={60}
          position={[0, -0.01, 1]}
        />

        {/* Zone Floor Boundaries (clickable) */}
        {Object.entries(ZONE_BOUNDS).map(([zid, z]) =>
          visibleZones[zid] ? (
            <group key={zid} position={z.center}>
              <mesh
                rotation={[-Math.PI / 2, 0, 0]}
                position={[0, 0.01, 0]}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedPart({ kind: "zone", id: zid });
                }}
              >
                <planeGeometry args={z.size} />
                <meshStandardMaterial
                  color={z.color}
                  transparent
                  opacity={selectedPart?.kind === "zone" && selectedPart.id === zid ? 0.24 : 0.11}
                />
              </mesh>
              <Html position={[0, 0.1, z.size[1] / 2 - 0.5]} center distanceFactor={24} style={{ pointerEvents: "none" }}>
                <div className="text-[10px] font-mono tracking-widest text-slate-300/90 uppercase whitespace-nowrap">
                  {z.name}
                </div>
              </Html>
            </group>
          ) : null
        )}

        {/* Clickable Pipes */}
        {PIPE_SEGMENTS.map((seg) => (
          <Pipe
            key={seg.id}
            id={seg.id}
            from={seg.from}
            to={seg.to}
            flow={routes[seg.id] ?? 0}
            type={seg.type}
            selected={selectedPart?.kind === "pipe" && selectedPart.id === seg.id}
            onSelect={(pid) => setSelectedPart({ kind: "pipe", id: pid })}
          />
        ))}

        {/* 15 Primary Equipment Units */}
        {SCENE_MANIFEST.map((m) =>
          visibleZones[m.zone_id] ? (
            <MachineMesh
              key={m.machine_id}
              manifest={m}
              machine={machineMap[m.machine_id]}
              selected={selectedMachineId === m.machine_id}
              onSelect={setSelectedMachineId}
            />
          ) : null
        )}

        <OrbitControls makeDefault enableDamping dampingFactor={0.08} maxPolarAngle={Math.PI / 2.05} />
      </Canvas>
    </div>
  );
}
