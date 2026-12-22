"use client";

import React, { useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Html, Grid, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { Machine, usePlantStore } from "@/stores/plantStore";
import { PIPE_SEGMENTS, SCENE_MANIFEST, SceneMachineManifest, ZONE_BOUNDS } from "@/scene/sceneManifest";

const STATE_COLOR: Record<string, string> = {
  RUNNING: "#10b981",
  STOPPED: "#64748b",
  WARNING: "#f59e0b",
  FAULT: "#ef4444",
  MAINTENANCE: "#06b6d4",
  COMMUNICATION_LOST: "#475569",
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
  const color = STATE_COLOR[state] || "#64748b";
  const isRunning = state === "RUNNING";
  const levelPct = machine?.metrics?.level_pct ?? 45;

  useFrame((_, delta) => {
    if (rotorRef.current && isRunning) {
      rotorRef.current.rotation.y += delta * 6.0;
      rotorRef.current.rotation.z += delta * 2.0;
    }
  });

  const renderBody = () => {
    switch (manifest.kind) {
      case "tank": {
        const fillH = Math.max(0.1, (levelPct / 100) * 2.2);
        return (
          <group>
            {/* Outer brushed steel shell */}
            <mesh position={[0, 1.35, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.95, 0.95, 2.5, 28]} />
              <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.28} transparent opacity={0.72} />
            </mesh>
            {/* Live milk / CIP liquid level */}
            <mesh position={[0, 0.25 + fillH / 2, 0]}>
              <cylinderGeometry args={[0.84, 0.84, fillH, 24]} />
              <meshStandardMaterial
                color={manifest.machine_id === "M-501" ? "#38bdf8" : "#f8fafc"}
                emissive={manifest.machine_id === "M-501" ? "#0284c7" : "#cbd5e1"}
                emissiveIntensity={0.22}
                roughness={0.2}
              />
            </mesh>
            {/* Dome cap */}
            <mesh position={[0, 2.6, 0]}>
              <sphereGeometry args={[0.95, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
              <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.25} />
            </mesh>
          </group>
        );
      }
      case "pump":
        return (
          <group>
            <mesh position={[0, 0.55, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.45, 0.45, 0.9, 20]} />
              <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.3} />
            </mesh>
            <mesh ref={rotorRef} position={[0, 0.55, 0.5]}>
              <torusGeometry args={[0.28, 0.08, 12, 24]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={isRunning ? 0.6 : 0.1} />
            </mesh>
          </group>
        );
      case "phe":
      case "cooler":
        return (
          <group>
            {[-0.4, -0.2, 0, 0.2, 0.4].map((x, idx) => (
              <mesh key={idx} position={[x, 0.95, 0]} castShadow>
                <boxGeometry args={[0.1, 1.5, 1.1]} />
                <meshStandardMaterial
                  color={manifest.kind === "cooler" ? "#0ea5e9" : "#f97316"}
                  metalness={0.65}
                  roughness={0.3}
                />
              </mesh>
            ))}
          </group>
        );
      case "homogenizer":
        return (
          <RoundedBox args={[1.4, 1.3, 1.2]} radius={0.08} position={[0, 0.65, 0]} castShadow>
            <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.25} />
          </RoundedBox>
        );
      case "holding":
        return (
          <group>
            {[0.4, 0.9, 1.4].map((y, i) => (
              <mesh key={i} position={[0, y, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.14, 0.14, 1.8, 16]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.2} />
              </mesh>
            ))}
          </group>
        );
      case "valve":
        return (
          <group>
            <mesh position={[0, 0.65, 0]} castShadow>
              <coneGeometry args={[0.45, 0.9, 16]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} metalness={0.6} />
            </mesh>
            <mesh position={[0, 1.25, 0]}>
              <cylinderGeometry args={[0.12, 0.12, 0.5, 12]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.8} />
            </mesh>
          </group>
        );
      case "filler":
      case "packager":
        return (
          <group>
            <RoundedBox args={[2.0, 1.6, 1.3]} radius={0.06} position={[0, 0.8, 0]} castShadow>
              <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.35} />
            </RoundedBox>
            <mesh position={[0, 1.7, 0]}>
              <boxGeometry args={[1.6, 0.18, 0.9]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.25} />
            </mesh>
          </group>
        );
      default:
        return (
          <RoundedBox args={[1.1, 1.4, 1.1]} radius={0.08} position={[0, 0.7, 0]} castShadow>
            <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.3} />
          </RoundedBox>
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
    >
      {/* Base plinth */}
      <mesh position={[0, 0.06, 0]} receiveShadow>
        <boxGeometry args={[2.1, 0.12, 2.1]} />
        <meshStandardMaterial
          color={selected ? "#0ea5e9" : "#0f172a"}
          emissive={selected ? "#0284c7" : "#000000"}
          emissiveIntensity={selected ? 0.5 : 0}
        />
      </mesh>

      {renderBody()}

      {/* Status beacon */}
      <mesh position={[0, 3.1, 0]}>
        <sphereGeometry args={[0.16, 16, 16]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.2} />
      </mesh>

      {/* Crisp floating label */}
      <Html position={[0, 3.55, 0]} center distanceFactor={18} style={{ pointerEvents: "none" }}>
        <div
          className={`px-2 py-0.5 rounded text-[10px] font-mono tracking-wider whitespace-nowrap border backdrop-blur-md shadow-lg ${
            selected
              ? "bg-sky-500/20 border-sky-400 text-sky-200"
              : "bg-slate-950/85 border-slate-700/80 text-slate-200"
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
      : "#1e3a5f"
    : type === "RETURN"
    ? active
      ? "#f59e0b"
      : "#3f2e18"
    : active
    ? "#10b981"
    : "#1e293b";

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
      <cylinderGeometry args={[selected ? 0.11 : 0.08, selected ? 0.11 : 0.08, len, 10]} />
      <meshStandardMaterial
        color={baseColor}
        emissive={selected ? "#38bdf8" : active ? baseColor : "#000000"}
        emissiveIntensity={selected ? 0.8 : active ? 0.55 : 0}
        metalness={0.5}
        roughness={0.3}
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
    <div className="relative w-full h-[640px] rounded-xl border border-slate-800/80 bg-[#06090f] overflow-hidden shadow-2xl">
      {/* Top HUD Overlay */}
      <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex flex-wrap gap-1.5 pointer-events-auto">
          {Object.entries(ZONE_BOUNDS).map(([zid, z]) => (
            <button
              key={zid}
              onClick={() => toggleZone(zid)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-mono border transition ${
                visibleZones[zid]
                  ? "bg-slate-900/90 border-slate-700 text-slate-100"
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
              className="px-2.5 py-1 rounded-md text-[11px] font-mono bg-slate-900/90 border border-slate-700 text-slate-300 hover:text-white hover:border-sky-500/60 transition"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <Canvas shadows camera={{ position: camPreset, fov: 45 }}>
        <color attach="background" args={["#06090f"]} />
        <fog attach="fog" args={["#06090f", 32, 75]} />
        <ambientLight intensity={0.45} />
        <directionalLight position={[12, 24, 14]} intensity={1.3} castShadow />
        <pointLight position={[-14, 10, -4]} intensity={0.6} color="#38bdf8" />
        <pointLight position={[12, 10, 6]} intensity={0.5} color="#10b981" />

        <Grid
          args={[55, 35]}
          cellSize={1}
          cellThickness={0.5}
          cellColor="#1e293b"
          sectionSize={5}
          sectionThickness={1}
          sectionColor="#334155"
          fadeDistance={55}
          position={[0, -0.01, 1]}
        />

        {/* Zone Floor Boundaries (clickable for description) */}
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
                  opacity={selectedPart?.kind === "zone" && selectedPart.id === zid ? 0.18 : 0.06}
                />
              </mesh>
              <Html position={[0, 0.1, z.size[1] / 2 - 0.5]} center distanceFactor={24} style={{ pointerEvents: "none" }}>
                <div className="text-[10px] font-mono tracking-widest text-slate-400/80 uppercase whitespace-nowrap">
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
