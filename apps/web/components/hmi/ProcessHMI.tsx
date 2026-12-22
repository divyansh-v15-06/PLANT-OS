"use client";

import React from "react";
import { usePlantStore } from "@/stores/plantStore";

const STATE_BG: Record<string, string> = {
  RUNNING: "border-emerald-500/60 bg-emerald-950/30 text-emerald-300",
  STOPPED: "border-slate-700 bg-slate-900/80 text-slate-400",
  WARNING: "border-amber-500/60 bg-amber-950/30 text-amber-300",
  FAULT: "border-red-500/70 bg-red-950/40 text-red-300",
};

export function ProcessHMI() {
  const machines = usePlantStore((s) => s.machines);
  const selectedMachineId = usePlantStore((s) => s.selectedMachineId);
  const setSelectedMachineId = usePlantStore((s) => s.setSelectedMachineId);
  const setSelectedPart = usePlantStore((s) => s.setSelectedPart);
  const routes = usePlantStore((s) => s.routes);

  const byId = Object.fromEntries(machines.map((m) => [m.id, m]));

  const renderNode = (id: string, subtitle: string) => {
    const m = byId[id];
    const st = m?.state || "STOPPED";
    const active = selectedMachineId === id;
    return (
      <button
        key={id}
        onClick={() => setSelectedMachineId(id)}
        className={`p-3 rounded-lg border text-left transition-all ${STATE_BG[st] || STATE_BG.STOPPED} ${
          active ? "ring-2 ring-sky-400 shadow-lg shadow-sky-500/10" : "hover:border-slate-500"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-bold">{id}</span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/40">{st}</span>
        </div>
        <div className="text-[11px] text-slate-300 mt-1 truncate">{m?.name || id}</div>
        <div className="text-[11px] font-mono text-slate-200 mt-1.5 tabular-nums">{subtitle}</div>
      </button>
    );
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-800/80 bg-[#0b111d] p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold tracking-wide text-slate-100">
              PROCESS P&ID FLOW DIAGRAM · PRODUCT CIRCUIT (Z01 → Z04)
            </h3>
            <p className="text-xs text-slate-400">
              Click any unit to inspect live tags, trends, and submit supervisory commands.
            </p>
          </div>
          <div className="flex gap-2 text-[11px] font-mono">
            <button
              onClick={() => setSelectedPart({ kind: "pipe", id: "R-05" })}
              className="px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-700/50 text-emerald-400 hover:border-emerald-400"
            >
              ● PRODUCT R-05: {(routes["R-05"] ?? 0).toFixed(1)} L/min
            </button>
            <button
              onClick={() => setSelectedPart({ kind: "pipe", id: "R-10" })}
              className="px-2 py-0.5 rounded bg-amber-950/60 border border-amber-700/50 text-amber-400 hover:border-amber-400"
            >
              ● DIVERT R-10: {(routes["R-10"] ?? 0).toFixed(1)} L/min
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {renderNode("M-101", `${(byId["M-101"]?.metrics?.flow_l_min ?? 0).toFixed(1)} L/min · ${(byId["M-101"]?.metrics?.actual_rpm ?? 0).toFixed(0)} RPM`)}
          {renderNode("M-102", `ΔP: ${(byId["M-102"]?.metrics?.diff_pressure_bar ?? 0).toFixed(2)} bar · ${(byId["M-102"]?.metrics?.loading_pct ?? 0).toFixed(1)}%`)}
          {renderNode("M-103", `Lvl: ${(byId["M-103"]?.metrics?.level_pct ?? 0).toFixed(1)}% · ${(byId["M-103"]?.metrics?.temp_c ?? 0).toFixed(1)} °C`)}
          {renderNode("M-201", `Lvl: ${(byId["M-201"]?.metrics?.level_pct ?? 0).toFixed(1)}% · ${(byId["M-201"]?.metrics?.volume_l ?? 0).toFixed(0)} L`)}
          {renderNode("M-202", `Out: ${(byId["M-202"]?.metrics?.outlet_temp_c ?? 0).toFixed(1)} °C · SP ${(byId["M-202"]?.metrics?.target_temp_c ?? 73.5).toFixed(1)} °C`)}
          {renderNode("M-203", `Press: ${(byId["M-203"]?.metrics?.pressure_bar ?? 0).toFixed(1)} bar`)}
          {renderNode("M-204", `Temp: ${(byId["M-204"]?.metrics?.outlet_temp_c ?? 0).toFixed(1)} °C · ${(byId["M-204"]?.metrics?.residence_time_s ?? 0).toFixed(1)}s`)}
          {renderNode("M-205", byId["M-205"]?.metrics?.diverted ? "DIVERTED → M-201" : "FORWARD → Z03")}
          {renderNode("M-301", `Out: ${(byId["M-301"]?.metrics?.outlet_temp_c ?? 0).toFixed(1)} °C`)}
          {renderNode("M-302", `Lvl: ${(byId["M-302"]?.metrics?.level_pct ?? 0).toFixed(1)}% · ${(byId["M-302"]?.metrics?.temp_c ?? 0).toFixed(1)} °C`)}
          {renderNode("M-401", `Filled: ${(byId["M-401"]?.metrics?.total_count ?? 0).toFixed(0)} btl`)}
          {renderNode("M-402", `Cases: ${(byId["M-402"]?.metrics?.completed_cases ?? 0).toFixed(0)}`)}
        </div>
      </div>

      <div className="rounded-xl border border-slate-800/80 bg-[#0b111d] p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold tracking-wide text-sky-300">
            ISOLATED CIP CIRCUIT (Z05)
          </h3>
          <span className="text-[11px] font-mono text-sky-400">
            CIP FLOW: {(routes["R-CIP-01"] ?? 0).toFixed(1)} L/min
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {renderNode("M-501", `Lvl: ${(byId["M-501"]?.metrics?.level_pct ?? 0).toFixed(1)}% · ${(byId["M-501"]?.metrics?.temp_c ?? 0).toFixed(1)} °C`)}
          {renderNode("M-502", `${(byId["M-502"]?.metrics?.flow_l_min ?? 0).toFixed(1)} L/min`)}
          {renderNode("M-503", `Return: ${(byId["M-503"]?.metrics?.return_flow_l_min ?? 0).toFixed(1)} L/min · ${(byId["M-503"]?.metrics?.return_temp_c ?? 0).toFixed(1)} °C`)}
        </div>
      </div>
    </div>
  );
}
