"use client";

import React, { useState } from "react";
import { apiFetch } from "@/lib/api";
import { usePlantStore } from "@/stores/plantStore";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  Play,
  Sparkles,
  X,
  Zap,
} from "lucide-react";

export type NavTab =
  | "overview"
  | "twin"
  | "hmi"
  | "alarms"
  | "historian"
  | "production"
  | "cip"
  | "faultlab"
  | "audit"
  | "admin";

interface TutorialStep {
  title: string;
  badge: string;
  tab: NavTab;
  machineId?: string;
  summary: string;
  howItWorks: string[];
  tryItLabel?: string;
  tryItAction?: () => Promise<void>;
}

const MACHINE_GUIDE = [
  { id: "M-101", zone: "Z01 Reception", role: "Reception Pump — pulls raw cold milk (4.5°C) into the factory." },
  { id: "M-102", zone: "Z01 Reception", role: "Milk Filter — strains impurities; if it clogs, pressure rises and flow drops." },
  { id: "M-103", zone: "Z01 Reception", role: "Raw Milk Tank (10,000 L) — buffers raw milk before processing." },
  { id: "M-201", zone: "Z02 Processing", role: "Balance Tank (1,000 L) — keeps steady feed into the pasteurizer." },
  { id: "M-202", zone: "Z02 Processing", role: "Plate Heat Exchanger — heats milk to 73.5°C to simulate pasteurization." },
  { id: "M-203", zone: "Z02 Processing", role: "Homogenizer — applies 180 bar pressure so cream doesn't separate." },
  { id: "M-204", zone: "Z02 Processing", role: "Holding Tube — holds hot milk for ≥15 seconds to ensure treatment." },
  { id: "M-205", zone: "Z02 Processing", role: "Diversion Valve — safety gate! Sends milk forward if ≥72°C, or diverts back to M-201 if too cold." },
  { id: "M-301", zone: "Z03 Cooling", role: "Cooling Unit — rapidly chills hot milk back down to 4.0°C." },
  { id: "M-302", zone: "Z03 Cooling", role: "Processed Milk Tank (12,000 L) — stores chilled milk ready for bottling." },
  { id: "M-401", zone: "Z04 Packaging", role: "Bottle Filler — fills 1 L bottles and tracks accepted vs. rejected bottles." },
  { id: "M-402", zone: "Z04 Packaging", role: "Capping & Packaging — packs 12 bottles into each finished case." },
  { id: "M-501", zone: "Z05 CIP", role: "CIP Solution Tank — holds hot cleaning solution (70°C) for washing pipes." },
  { id: "M-502", zone: "Z05 CIP", role: "CIP Pump — circulates cleaning fluid (locked out while M-101 milk pump is on!)." },
  { id: "M-503", zone: "Z05 CIP", role: "CIP Return Unit — returns used cleaning solution back to M-501." },
];

export function TutorialTour({
  open,
  onClose,
  onNavigate,
}: {
  open: boolean;
  onClose: () => void;
  onNavigate: (tab: NavTab) => void;
}) {
  const setSelectedMachineId = usePlantStore((s) => s.setSelectedMachineId);
  const [stepIdx, setStepIdx] = useState(0);
  const [mode, setMode] = useState<"quest" | "guide">("quest");
  const [actionStatus, setActionStatus] = useState<string | null>(null);

  if (!open) return null;

  const steps: TutorialStep[] = [
    {
      title: "Welcome to PLANT//OS!",
      badge: "QUEST 1 · THE BIG PICTURE",
      tab: "twin",
      machineId: "M-103",
      summary:
        "You are looking at a live, software-simulated Dairy Processing Factory. Every number you see comes from real physics equations—nothing is random!",
      howItWorks: [
        "1. Python Physics Simulator: calculates milk flow, tank levels, heating, cooling, and bottle counts 10 times per second.",
        "2. 5 Virtual PLCs: act like real factory controllers talking over industrial Modbus TCP.",
        "3. Go SCADA Backend: collects PLC data, checks alarms, logs history, and enforces user permissions.",
        "4. 3D Digital Twin (this screen): shows the live factory state in 3D—green means running, amber means warning, red means fault!",
      ],
    },
    {
      title: "Explore the 3D Factory & 5 Zones",
      badge: "QUEST 2 · NAVIGATION",
      tab: "twin",
      machineId: "M-101",
      summary:
        "Milk flows from left to right across 4 production zones, plus a 5th cleaning zone (CIP) in the front-left.",
      howItWorks: [
        "Z01 Reception (Blue): Raw milk enters M-101 pump → M-102 filter → M-103 storage tank.",
        "Z02 Processing (Green): Milk is heated in M-202, homogenized in M-203, held in M-204, and checked by M-205 Diversion Valve.",
        "Z03 Cooling (Indigo): M-301 chills milk back to 4°C into M-302 tank.",
        "Z04 Packaging (Purple): M-401 fills bottles and M-402 packs them into cases.",
        "Tip: Drag to rotate the 3D view, scroll to zoom, and click any machine to inspect it on the right!",
      ],
    },
    {
      title: "Control a Machine (M-101 Pump)",
      badge: "QUEST 3 · HANDS-ON CONTROL",
      tab: "twin",
      machineId: "M-101",
      summary:
        "Let's change the speed of the Reception Pump (M-101) from the control panel on the right and watch the flow rate react.",
      howItWorks: [
        "When you click 'Set RPM' or 'Stop', the browser sends a command to Go SCADA.",
        "Go writes to Virtual PLC-01 over Modbus TCP, which updates the Python simulator.",
        "Notice how changing M-101's RPM changes its flow (L/min) and downstream tank M-103!",
      ],
      tryItLabel: "Try It: Set M-101 to 1400 RPM",
      tryItAction: async () => {
        setSelectedMachineId("M-101");
        await apiFetch("/api/v1/commands", {
          method: "POST",
          body: JSON.stringify({
            machine_id: "M-101",
            command: "SET_SPEED",
            parameters: { rpm: 1400 },
            reason: "Tutorial quest 3",
            idempotency_key: `tut-rpm-${Date.now()}`,
          }),
        });
        setActionStatus("Sent 1400 RPM to M-101 via Modbus! Watch flow & RPM rise on the right.");
      },
    },
    {
      title: "Process HMI (2D Schematic View)",
      badge: "QUEST 4 · PROCESS P&ID",
      tab: "hmi",
      machineId: "M-202",
      summary:
        "Operators use the 2D Process HMI to read temperatures, pressures, and tank levels at a glance.",
      howItWorks: [
        "Look at M-202 (Plate Heat Exchanger): it heats milk to 73.5°C.",
        "M-204 (Holding Tube) checks that milk stays ≥72.0°C for at least 15 seconds.",
        "If temperature ever drops below 72.0°C, M-205 (Diversion Valve) automatically switches from FORWARD → Z03 to DIVERTED → M-201 so under-heated milk never reaches bottles!",
      ],
    },
    {
      title: "Fault Lab: Break Something on Purpose!",
      badge: "QUEST 5 · FAULT SIMULATION",
      tab: "faultlab",
      summary:
        "The Fault Lab lets you inject realistic factory failures and watch how the plant and alarm system respond.",
      howItWorks: [
        "FILTER_BLOCKAGE on M-102: filter clogs → differential pressure spikes → flow drops → HIGH alarm fires.",
        "HEATING_LOSS on M-202: heater fails → temp drops below 72°C → CRITICAL alarm fires → M-205 diverts milk!",
        "PACKAGING_JAM on M-402: line jams → bottle filler M-401 automatically stops.",
        "You can also speed up the simulation clock (up to 10x) to see long-term effects quickly!",
      ],
      tryItLabel: "Try It: Inject Filter Blockage on M-102",
      tryItAction: async () => {
        await apiFetch("/api/v1/simulation/faults", {
          method: "POST",
          body: JSON.stringify({ fault_type: "FILTER_BLOCKAGE", target_machine_id: "M-102" }),
        });
        setActionStatus("Injected FILTER_BLOCKAGE on M-102! Check the Alarms tab or click Clear in Fault Lab.");
      },
    },
    {
      title: "Alarms & Historian Trends",
      badge: "QUEST 6 · ALARMS & DATA",
      tab: "alarms",
      summary:
        "When a threshold is crossed, the SCADA Alarm Engine raises an alarm and records it in the event log.",
      howItWorks: [
        "Acknowledge ('Ack'): tells the team you saw the alarm, but the alarm stays active until the actual problem is fixed!",
        "Historian Tab: plots live time-series graphs for any sensor tag and lets you download a CSV file.",
        "Production & OEE Tab: tracks bottles filled, cases packed, and Overall Equipment Effectiveness (OEE).",
      ],
      tryItLabel: "Reset Plant to Clean Healthy State",
      tryItAction: async () => {
        await apiFetch("/api/v1/simulation/reset", { method: "POST" });
        setActionStatus("Plant reset to healthy baseline! All faults cleared.");
      },
    },
    {
      title: "CIP Cleaning & Safety Interlocks",
      badge: "QUEST 7 · CIP & COMPLETE!",
      tab: "cip",
      summary:
        "Cleaning-In-Place (CIP) washes the factory pipes with hot solution—and has a built-in safety interlock.",
      howItWorks: [
        "You can never run milk (M-101) and cleaning chemicals (M-502) at the same time!",
        "Clicking 'Start CIP Cycle' automatically stops M-101 first, then circulates 4 phases: PRE_RINSE → CAUSTIC_WASH → INTERMEDIATE_RINSE → SANITIZE.",
        "You're ready! Explore the 3D Twin, try breaking things in Fault Lab, or open the Machine Field Guide above anytime.",
      ],
    },
  ];

  const current = steps[stepIdx];

  const goTo = (idx: number) => {
    setActionStatus(null);
    setStepIdx(idx);
    const target = steps[idx];
    onNavigate(target.tab);
    if (target.machineId) {
      setSelectedMachineId(target.machineId);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 w-[94vw] max-w-lg rounded-2xl border border-sky-500/50 bg-[#0b111d]/95 backdrop-blur-xl shadow-2xl shadow-sky-950/50 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-sky-950/80 to-slate-900 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-sky-400" />
          <span className="text-xs font-mono font-bold tracking-wider text-sky-300">
            PLANT//OS ACADEMY
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setMode(mode === "quest" ? "guide" : "quest")}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-mono text-slate-200"
          >
            {mode === "quest" ? <BookOpen className="w-3 h-3" /> : <Compass className="w-3 h-3" />}
            {mode === "quest" ? "15-Machine Guide" : "Back to Quests"}
          </button>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
            title="Close Tutorial"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {mode === "guide" ? (
        <div className="p-4 max-h-[65vh] overflow-y-auto space-y-2">
          <div className="text-xs text-slate-400 mb-2">
            Click any machine ID to highlight it in the factory:
          </div>
          {MACHINE_GUIDE.map((m) => (
            <button
              key={m.id}
              onClick={() => {
                setSelectedMachineId(m.id);
                onNavigate("twin");
              }}
              className="w-full text-left rounded-lg bg-slate-950/70 hover:bg-slate-900 border border-slate-800 px-3 py-2 transition"
            >
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-sky-400 font-bold">{m.id}</span>
                <span className="text-[10px] text-slate-500">{m.zone}</span>
              </div>
              <div className="text-xs text-slate-300 mt-0.5">{m.role}</div>
            </button>
          ))}
        </div>
      ) : (
        <div className="p-5 space-y-4">
          {/* Progress bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-mono text-sky-400">
              <span>{current.badge}</span>
              <span>
                {stepIdx + 1} / {steps.length}
              </span>
            </div>
            <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-sky-500 transition-all duration-300"
                style={{ width: `${((stepIdx + 1) / steps.length) * 100}%` }}
              />
            </div>
          </div>

          <div>
            <h3 className="text-base font-bold text-white">{current.title}</h3>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">{current.summary}</p>
          </div>

          <ul className="space-y-1.5 rounded-xl bg-slate-950/70 border border-slate-800/80 p-3 text-xs text-slate-300">
            {current.howItWorks.map((line, i) => (
              <li key={i} className="leading-relaxed">
                {line}
              </li>
            ))}
          </ul>

          {current.tryItLabel && current.tryItAction && (
            <button
              onClick={current.tryItAction}
              className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition"
            >
              <Zap className="w-3.5 h-3.5" />
              {current.tryItLabel}
            </button>
          )}

          {actionStatus && (
            <div className="text-xs font-mono text-emerald-300 bg-emerald-950/40 border border-emerald-700/50 rounded-lg px-3 py-2">
              {actionStatus}
            </div>
          )}

          {/* Footer controls */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-800">
            <button
              disabled={stepIdx === 0}
              onClick={() => goTo(stepIdx - 1)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs text-slate-200"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Back
            </button>

            {stepIdx < steps.length - 1 ? (
              <button
                onClick={() => goTo(stepIdx + 1)}
                className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white"
              >
                Next Quest <ChevronRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
              >
                <Play className="w-3.5 h-3.5" /> Start Exploring!
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
