"use client";

import React, { useState } from "react";
import { apiFetch } from "@/lib/api";
import { usePlantStore } from "@/stores/plantStore";
import { PART_DESCRIPTIONS } from "@/scene/sceneManifest";
import { Activity, Info, Play, Square, Wrench, AlertTriangle } from "lucide-react";

const CONTROLLABLE_MACHINES = new Set(["M-101", "M-202", "M-203", "M-301", "M-401", "M-402", "M-502"]);

export function MachineDetailDrawer() {
  const machines = usePlantStore((s) => s.machines);
  const setMachines = usePlantStore((s) => s.setMachines);
  const selectedId = usePlantStore((s) => s.selectedMachineId);
  const selectedPart = usePlantStore((s) => s.selectedPart);
  const setSelectedMachineId = usePlantStore((s) => s.setSelectedMachineId);
  const routes = usePlantStore((s) => s.routes);
  const telemetry = usePlantStore((s) => s.telemetry);
  const alarms = usePlantStore((s) => s.alarms);
  const [cmdMsg, setCmdMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rpmInput, setRpmInput] = useState("1200");
  const [tempInput, setTempInput] = useState("73.5");

  const partDesc = selectedPart ? PART_DESCRIPTIONS[selectedPart.id] : null;

  if (selectedPart && selectedPart.kind !== "machine" && partDesc) {
    const isPipe = selectedPart.kind === "pipe";
    const flow = isPipe ? routes[selectedPart.id] ?? 0 : null;
    const zoneMachines = !isPipe ? machines.filter((m) => m.zone_id === selectedPart.id) : [];

    return (
      <div className="rounded-xl border border-slate-800/80 bg-[#0b111d] p-5 space-y-4">
        <div className="border-b border-slate-800 pb-3">
          <span className="font-mono text-xs px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/40">
            {isPipe ? "PIPE ROUTE" : "FACTORY ZONE"} · {selectedPart.id}
          </span>
          <h3 className="text-base font-semibold text-white mt-2">{partDesc.title}</h3>
        </div>

        <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 space-y-2 text-xs">
          <div className="flex items-center gap-1.5 font-mono text-sky-400 text-[11px]">
            <Info className="w-3.5 h-3.5" /> WHAT IT DOES
          </div>
          <p className="text-slate-200 leading-relaxed">{partDesc.role}</p>
          <p className="text-slate-400 font-mono text-[11px]">{partDesc.engineering}</p>
          <p className="text-amber-300/90 text-[11px]">
            <strong>If it fails:</strong> {partDesc.ifFails}
          </p>
        </div>

        {isPipe && flow !== null && (
          <div className="rounded-lg bg-slate-900/70 border border-slate-800 px-3 py-2">
            <div className="text-[10px] font-mono text-slate-400">LIVE FLOW RATE</div>
            <div className="text-lg font-mono font-bold text-emerald-400 tabular-nums">{flow.toFixed(2)} L/min</div>
          </div>
        )}

        {!isPipe && zoneMachines.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-xs font-mono text-slate-400">MACHINES IN THIS ZONE (CLICK TO INSPECT)</div>
            <div className="grid grid-cols-1 gap-1.5">
              {zoneMachines.map((zm) => (
                <button
                  key={zm.id}
                  onClick={() => setSelectedMachineId(zm.id)}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-950/70 hover:bg-slate-900 border border-slate-800 text-xs font-mono"
                >
                  <span className="text-sky-400 font-bold">{zm.id} · {zm.name}</span>
                  <span className="text-slate-300">{zm.state}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const machine = machines.find((m) => m.id === selectedId);
  if (!machine) {
    return (
      <div className="rounded-xl border border-slate-800/80 bg-[#0b111d] p-5 text-sm text-slate-400">
        Click any machine, pipe, or zone in the 3D Twin or Process HMI to see its description, live telemetry, and controls.
      </div>
    );
  }

  const machineTags = Object.values(telemetry).filter((t) => t.machine_id === machine.id);
  const machineAlarms = alarms.filter((a) => a.machine_id === machine.id);

  const sendCommand = async (command: string, parameters: Record<string, any> = {}) => {
    setBusy(true);
    setCmdMsg(null);
    try {
      const res = await apiFetch<{ command_id: string; status: string }>("/api/v1/commands", {
        method: "POST",
        body: JSON.stringify({
          machine_id: machine.id,
          command,
          parameters,
          reason: "HMI operator action",
          idempotency_key: `${machine.id}-${command}-${Date.now()}`,
        }),
      });
      setCmdMsg(`Command ${res.command_id}: ${res.status}...`);
      await new Promise((r) => setTimeout(r, 500));
      const finalCmd = await apiFetch<{ command_id: string; status: string; error_message?: string }>(
        `/api/v1/commands/${res.command_id}`
      );
      setCmdMsg(
        finalCmd.error_message
          ? `Command ${finalCmd.command_id}: ${finalCmd.status} (${finalCmd.error_message})`
          : `Command ${finalCmd.command_id}: ${finalCmd.status}`
      );
      const refreshed = await apiFetch<any[]>("/api/v1/machines");
      setMachines(refreshed);
    } catch (e: any) {
      setCmdMsg(`Error: ${e.message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-800/80 bg-[#0b111d] p-5 space-y-4">
      <div className="flex items-start justify-between border-b border-slate-800 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-bold text-sky-400">{machine.id}</span>
            <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
              {machine.zone_id} · {machine.plc_id}
            </span>
          </div>
          <h3 className="text-base font-semibold text-white mt-1">{machine.name}</h3>
        </div>
        <span
          className={`px-2.5 py-1 rounded text-xs font-mono font-semibold ${
            machine.state === "RUNNING"
              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
              : machine.state === "FAULT"
              ? "bg-red-500/20 text-red-300 border border-red-500/40"
              : machine.state === "WARNING"
              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
              : "bg-slate-800 text-slate-300"
          }`}
        >
          {machine.state}
        </span>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap gap-2">
        {CONTROLLABLE_MACHINES.has(machine.id) ? (
          <>
            <button
              disabled={busy}
              onClick={() => sendCommand("START")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-medium text-white transition"
            >
              <Play className="w-3.5 h-3.5" /> Start
            </button>
            <button
              disabled={busy}
              onClick={() => sendCommand("STOP")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-xs font-medium text-white transition"
            >
              <Square className="w-3.5 h-3.5" /> Stop
            </button>
          </>
        ) : (
          <span className="text-[11px] font-mono text-slate-400 bg-slate-900/80 border border-slate-800 rounded px-2.5 py-1">
            PASSIVE / AUTOMATIC UNIT · Driven by upstream flow &amp; recipe
          </span>
        )}
        {machine.id === "M-102" && (
          <button
            disabled={busy}
            onClick={() => sendCommand("RESET_FILTER")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-medium text-white transition"
          >
            <Wrench className="w-3.5 h-3.5" /> Clean Filter
          </button>
        )}
      </div>
      {(machine.type === "centrifugal_pump") && (
        <div className="flex items-center gap-2">
          <input
            type="number"
            value={rpmInput}
            onChange={(e) => setRpmInput(e.target.value)}
            className="w-24 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-xs font-mono text-white"
            placeholder="RPM"
          />
          <button
            disabled={busy}
            onClick={() => sendCommand("SET_SPEED", { rpm: Number(rpmInput) })}
            className="px-3 py-1 rounded-lg bg-sky-700 hover:bg-sky-600 text-xs font-medium text-white"
          >
            Set RPM
          </button>
        </div>
      )}
      {machine.id === "M-202" && (
        <div className="flex items-center gap-2">
          <input
            type="number"
            step="0.5"
            value={tempInput}
            onChange={(e) => setTempInput(e.target.value)}
            className="w-24 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-xs font-mono text-white"
            placeholder="°C"
          />
          <button
            disabled={busy}
            onClick={() => sendCommand("SET_TEMP", { temp_c: Number(tempInput) })}
            className="px-3 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 text-xs font-medium text-white"
          >
            Set Temp (°C)
          </button>
        </div>
      )}
      {cmdMsg && <div className="text-xs font-mono text-sky-300 bg-sky-950/40 border border-sky-800/50 rounded px-2.5 py-1.5">{cmdMsg}</div>}

      {partDesc && (
        <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 space-y-1.5 text-xs">
          <div className="flex items-center gap-1.5 font-mono text-sky-400 text-[11px]">
            <Info className="w-3.5 h-3.5" /> WHAT THIS MACHINE DOES
          </div>
          <p className="text-slate-200 leading-relaxed">{partDesc.role}</p>
          <p className="text-slate-400 font-mono text-[11px]">{partDesc.engineering}</p>
          <p className="text-amber-300/90 text-[11px]">
            <strong>If it fails:</strong> {partDesc.ifFails}
          </p>
        </div>
      )}

      {/* Live Metrics */}
      <div>
        <div className="flex items-center gap-1.5 text-xs font-mono text-slate-400 mb-2">
          <Activity className="w-3.5 h-3.5 text-sky-400" />
          LIVE PROCESS VALUES (SIMULATED)
        </div>
        <div className="grid grid-cols-2 gap-2">
          {Object.entries(machine.metrics || {}).map(([k, v]) => (
            <div key={k} className="rounded-lg bg-slate-900/70 border border-slate-800/80 px-3 py-2">
              <div className="text-[10px] font-mono text-slate-400 uppercase">{k.replace(/_/g, " ")}</div>
              <div className="text-sm font-mono font-semibold text-slate-100 tabular-nums mt-0.5">
                {typeof v === "number" ? v.toFixed(2) : String(v)}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Modbus Tag Quality */}
      {machineTags.length > 0 && (
        <div>
          <div className="text-xs font-mono text-slate-400 mb-1.5">PLC TAG QUALITY</div>
          <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
            {machineTags.map((t) => (
              <div key={t.tag_name} className="flex items-center justify-between text-[11px] font-mono bg-slate-950/60 px-2.5 py-1 rounded border border-slate-800/60">
                <span className="text-slate-300 truncate max-w-[190px]">{t.tag_name.split(".").slice(-2).join(".")}</span>
                <span className="text-slate-100 tabular-nums">
                  {t.value.toFixed(2)} {t.unit}
                </span>
                <span className={t.quality === "GOOD" ? "text-emerald-400" : "text-red-400"}>{t.quality}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Alarms */}
      {machineAlarms.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-mono text-amber-400">
            <AlertTriangle className="w-3.5 h-3.5" /> ACTIVE ALARMS
          </div>
          {machineAlarms.map((a) => (
            <div key={a.id} className="text-xs bg-red-950/40 border border-red-800/60 rounded p-2 text-red-200">
              <div className="font-mono font-semibold">{a.code} ({a.severity})</div>
              <div className="text-[11px] text-red-300/90">{a.message}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
