"use client";

import React, { useEffect, useState } from "react";
import { apiFetch, API_BASE } from "@/lib/api";
import { TelemetryPoint, usePlantStore } from "@/stores/plantStore";
import { AlertOctagon, BarChart3, Download, Droplets, Play, Pause, RotateCcw, Server, Shield, Terminal, Users } from "lucide-react";

export function HistorianPanel() {
  const telemetry = usePlantStore((s) => s.telemetry);
  const tagNames = Object.keys(telemetry);
  const [selectedTag, setSelectedTag] = useState<string>("PLANT.Z01.M103.TANK.LEVEL");
  const [series, setSeries] = useState<TelemetryPoint[]>([]);

  useEffect(() => {
    if (!selectedTag) return;
    apiFetch<TelemetryPoint[]>(`/api/v1/telemetry/tags/${encodeURIComponent(selectedTag)}`)
      .then(setSeries)
      .catch(() => {});
  }, [selectedTag, telemetry]);

  const vals = series.map((p) => p.value);
  const min = vals.length ? Math.min(...vals) : 0;
  const max = vals.length ? Math.max(...vals) : 100;
  const span = Math.max(0.01, max - min);

  const points = series
    .map((p, idx) => {
      const x = (idx / Math.max(1, series.length - 1)) * 760 + 20;
      const y = 200 - ((p.value - min) / span) * 160;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <div className="rounded-xl border border-slate-800/80 bg-[#0b111d] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-sky-400" />
          <h2 className="text-sm font-semibold text-slate-100">HISTORIAN TREND VIEWER</h2>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={selectedTag}
            onChange={(e) => setSelectedTag(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-200"
          >
            {(tagNames.length ? tagNames : ["PLANT.Z01.M103.TANK.LEVEL"]).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <a
            href={`${API_BASE}/api/v1/telemetry/export?tag=${encodeURIComponent(selectedTag)}&token=${encodeURIComponent(
              typeof window !== "undefined" ? localStorage.getItem("plant_os_token") || "" : ""
            )}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-mono text-slate-200"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </a>
        </div>
      </div>

      <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-4">
        <svg viewBox="0 0 800 220" className="w-full h-56">
          <line x1="20" y1="20" x2="780" y2="20" stroke="#1e293b" strokeDasharray="4 4" />
          <line x1="20" y1="110" x2="780" y2="110" stroke="#1e293b" strokeDasharray="4 4" />
          <line x1="20" y1="200" x2="780" y2="200" stroke="#1e293b" />
          {series.length > 1 && (
            <polyline fill="none" stroke="#38bdf8" strokeWidth="2.5" points={points} />
          )}
        </svg>
        <div className="flex justify-between text-[11px] font-mono text-slate-400 mt-2">
          <span>SAMPLES: {series.length}</span>
          <span>MIN: {min.toFixed(2)} · MAX: {max.toFixed(2)}</span>
          <span>LATEST: {vals.length ? vals[vals.length - 1].toFixed(2) : "—"}</span>
        </div>
      </div>
    </div>
  );
}

export function ProductionOEEPanel() {
  const oee = usePlantStore((s) => s.oee);
  const machines = usePlantStore((s) => s.machines);
  const filler = machines.find((m) => m.id === "M-401");
  const packager = machines.find((m) => m.id === "M-402");

  const cards = [
    { label: "OEE", val: oee ? `${(oee.oee * 100).toFixed(1)}%` : "—", color: "text-emerald-400" },
    { label: "AVAILABILITY", val: oee ? `${(oee.availability * 100).toFixed(1)}%` : "—", color: "text-sky-400" },
    { label: "PERFORMANCE", val: oee ? `${(oee.performance * 100).toFixed(1)}%` : "—", color: "text-indigo-400" },
    { label: "QUALITY", val: oee ? `${(oee.quality * 100).toFixed(1)}%` : "—", color: "text-teal-400" },
    { label: "BOTTLES FILLED", val: (filler?.metrics?.total_count ?? 0).toFixed(0), color: "text-white" },
    { label: "CASES PACKED", val: (packager?.metrics?.completed_cases ?? 0).toFixed(0), color: "text-purple-300" },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border border-slate-800/80 bg-[#0b111d] p-4">
            <div className="text-[10px] font-mono text-slate-400">{c.label}</div>
            <div className={`text-2xl font-mono font-bold mt-1 tabular-nums ${c.color}`}>{c.val}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function FaultLabPanel() {
  const simStatus = usePlantStore((s) => s.simStatus);
  const [faultType, setFaultType] = useState("FILTER_BLOCKAGE");
  const [target, setTarget] = useState("M-102");
  const [msg, setMsg] = useState<string | null>(null);

  const inject = async () => {
    try {
      const res = await apiFetch<{ id: string }>("/api/v1/simulation/faults", {
        method: "POST",
        body: JSON.stringify({ fault_type: faultType, target_machine_id: target }),
      });
      setMsg(`Injected ${faultType} on ${target} (${res.id})`);
    } catch (e: any) {
      setMsg(`Error: ${e.message}`);
    }
  };

  const clearFault = async (id: string) => {
    await apiFetch(`/api/v1/simulation/faults/${id}/clear`, { method: "POST" });
  };

  const simAction = async (path: string, method = "POST", body?: any) => {
    await apiFetch(path, { method, body: body ? JSON.stringify(body) : undefined });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="rounded-xl border border-slate-800/80 bg-[#0b111d] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <AlertOctagon className="w-4 h-4 text-red-400" />
          <h2 className="text-sm font-semibold text-slate-100">FAULT INJECTION LAB (ENGINEER)</h2>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-[11px] font-mono text-slate-400 block mb-1">FAULT TYPE</label>
            <select
              value={faultType}
              onChange={(e) => setFaultType(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-slate-100"
            >
              {[
                "PUMP_TRIP",
                "FILTER_BLOCKAGE",
                "VALVE_STUCK",
                "HEATING_LOSS",
                "COOLING_LOSS",
                "PACKAGING_JAM",
                "SENSOR_STUCK",
                "CIP_RETURN_FAULT",
              ].map((ft) => (
                <option key={ft} value={ft}>
                  {ft}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-mono text-slate-400 block mb-1">TARGET MACHINE</label>
            <select
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-slate-100"
            >
              {["M-101", "M-102", "M-103", "M-201", "M-202", "M-205", "M-301", "M-402", "M-502", "M-503"].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          onClick={inject}
          className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white transition"
        >
          Inject Fault
        </button>
        {msg && <div className="text-xs font-mono text-amber-300">{msg}</div>}

        <div className="space-y-2 pt-2 border-t border-slate-800">
          <div className="text-xs font-mono text-slate-400">ACTIVE FAULTS</div>
          {(simStatus?.active_faults || []).length === 0 ? (
            <div className="text-xs text-slate-500 font-mono">No active faults</div>
          ) : (
            simStatus?.active_faults.map((f: any) => (
              <div key={f.id} className="flex items-center justify-between bg-red-950/30 border border-red-800/50 rounded px-3 py-2 text-xs font-mono">
                <span className="text-red-200">{f.fault_type} → {f.target_machine_id}</span>
                <button onClick={() => clearFault(f.id)} className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200">
                  Clear
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-800/80 bg-[#0b111d] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Droplets className="w-4 h-4 text-sky-400" />
          <h2 className="text-sm font-semibold text-slate-100">SIMULATION CLOCK & SPEED</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => simAction("/api/v1/simulation/resume")} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white">
            <Play className="w-3.5 h-3.5" /> Resume
          </button>
          <button onClick={() => simAction("/api/v1/simulation/pause")} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-medium text-white">
            <Pause className="w-3.5 h-3.5" /> Pause
          </button>
          <button onClick={() => simAction("/api/v1/simulation/reset")} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-xs font-medium text-white">
            <RotateCcw className="w-3.5 h-3.5" /> Reset Plant
          </button>
        </div>
        <div className="flex gap-2">
          {[0.5, 1, 2, 5, 10].map((spd) => (
            <button
              key={spd}
              onClick={() => simAction("/api/v1/simulation/speed", "PATCH", { speed: spd })}
              className={`px-3 py-1.5 rounded border text-xs font-mono ${
                simStatus?.speed === spd ? "bg-sky-600 border-sky-400 text-white" : "bg-slate-900 border-slate-700 text-slate-300"
              }`}
            >
              {spd}x
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function EventsAndAuditPanel() {
  const events = usePlantStore((s) => s.events);
  const [audits, setAudits] = useState<any[]>([]);

  useEffect(() => {
    apiFetch<any[]>("/api/v1/audit-logs").then(setAudits).catch(() => {});
  }, []);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="rounded-xl border border-slate-800/80 bg-[#0b111d] p-5">
        <div className="flex items-center gap-2 mb-3">
          <Terminal className="w-4 h-4 text-sky-400" />
          <h3 className="text-sm font-semibold text-slate-100">OPERATIONAL EVENTS</h3>
        </div>
        <div className="space-y-1.5 max-h-96 overflow-y-auto">
          {events.slice().reverse().map((e) => (
            <div key={e.id} className="text-xs font-mono bg-slate-950/60 border border-slate-800/70 rounded px-3 py-2">
              <div className="flex justify-between text-slate-400 text-[10px]">
                <span>{e.event_type} · {e.machine_id || "PLANT"}</span>
                <span>{new Date(e.created_at).toLocaleTimeString()}</span>
              </div>
              <div className="text-slate-200 mt-0.5">{e.message}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-800/80 bg-[#0b111d] p-5">
        <div className="flex items-center gap-2 mb-3">
          <Shield className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm font-semibold text-slate-100">AUDIT TRAIL</h3>
        </div>
        <div className="space-y-1.5 max-h-96 overflow-y-auto">
          {audits.slice().reverse().map((a) => (
            <div key={a.id} className="text-xs font-mono bg-slate-950/60 border border-slate-800/70 rounded px-3 py-2">
              <div className="flex justify-between text-slate-400 text-[10px]">
                <span>{a.username} ({a.role})</span>
                <span>{new Date(a.created_at).toLocaleTimeString()}</span>
              </div>
              <div className="text-slate-200 mt-0.5">{a.action} → {a.resource}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CIPPanel() {
  const simStatus = usePlantStore((s) => s.simStatus);
  const machines = usePlantStore((s) => s.machines);
  const [msg, setMsg] = useState<string | null>(null);

  const m501 = machines.find((m) => m.id === "M-501");
  const m502 = machines.find((m) => m.id === "M-502");
  const m503 = machines.find((m) => m.id === "M-503");

  const startCIP = async () => {
    setMsg(null);
    try {
      await apiFetch("/api/v1/commands", {
        method: "POST",
        body: JSON.stringify({ machine_id: "M-101", command: "STOP", reason: "Prepare CIP interlock", idempotency_key: `cip-stop-${Date.now()}` }),
      });
      await new Promise((r) => setTimeout(r, 400));
      await apiFetch("/api/v1/commands", {
        method: "POST",
        body: JSON.stringify({ machine_id: "M-502", command: "START", reason: "Start CIP cycle", idempotency_key: `cip-start-${Date.now()}` }),
      });
      setMsg("CIP cycle started (M-101 stopped for product/CIP isolation).");
    } catch (e: any) {
      setMsg(`Error: ${e.message}`);
    }
  };

  const stopCIP = async () => {
    await apiFetch("/api/v1/commands", {
      method: "POST",
      body: JSON.stringify({ machine_id: "M-502", command: "STOP", reason: "Stop CIP cycle", idempotency_key: `cip-halt-${Date.now()}` }),
    });
    setMsg("CIP circulation stopped.");
  };

  const phases = ["PRE_RINSE", "CAUSTIC_WASH", "INTERMEDIATE_RINSE", "SANITIZE", "COMPLETE"];

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-800/80 bg-[#0b111d] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-sky-300">CLEANING-IN-PLACE (CIP) CIRCUIT · Z05</h2>
            <p className="text-xs text-slate-400">Mutually interlocked with product reception pump M-101.</p>
          </div>
          <div className="flex gap-2">
            <button onClick={startCIP} className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white">
              Start CIP Cycle
            </button>
            <button onClick={stopCIP} className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-xs font-semibold text-white">
              Stop CIP
            </button>
          </div>
        </div>
        {msg && <div className="text-xs font-mono text-sky-300">{msg}</div>}

        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          {phases.map((ph) => {
            const active = simStatus?.cip_phase === ph;
            return (
              <div
                key={ph}
                className={`rounded-lg border px-3 py-2 text-center font-mono text-xs ${
                  active ? "border-sky-400 bg-sky-500/20 text-sky-200 font-bold" : "border-slate-800 bg-slate-950/60 text-slate-500"
                }`}
              >
                {ph}
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-3 font-mono text-xs">
            <div className="text-slate-400">M-501 CIP TANK</div>
            <div className="text-lg text-white mt-1">{(m501?.metrics?.level_pct ?? 0).toFixed(1)}% · {(m501?.metrics?.temp_c ?? 0).toFixed(1)} °C</div>
          </div>
          <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-3 font-mono text-xs">
            <div className="text-slate-400">M-502 CIP PUMP</div>
            <div className="text-lg text-white mt-1">{(m502?.metrics?.flow_l_min ?? 0).toFixed(1)} L/min</div>
          </div>
          <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-3 font-mono text-xs">
            <div className="text-slate-400">M-503 CIP RETURN</div>
            <div className="text-lg text-white mt-1">{(m503?.metrics?.return_flow_l_min ?? 0).toFixed(1)} L/min · {(m503?.metrics?.return_temp_c ?? 0).toFixed(1)} °C</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminPanel() {
  const user = usePlantStore((s) => s.user);
  const [plcs, setPlcs] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);

  useEffect(() => {
    apiFetch<any[]>("/api/v1/admin/plcs").then(setPlcs).catch(() => {});
    if (user?.role === "Admin") {
      apiFetch<any[]>("/api/v1/admin/users").then(setUsers).catch(() => {});
    }
  }, [user]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="rounded-xl border border-slate-800/80 bg-[#0b111d] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Server className="w-4 h-4 text-sky-400" />
          <h3 className="text-sm font-semibold text-slate-100">VIRTUAL PLC ENDPOINT HEALTH</h3>
        </div>
        <div className="space-y-2">
          {plcs.map((p) => (
            <div key={p.id} className="flex items-center justify-between bg-slate-950/70 border border-slate-800 rounded px-3 py-2 text-xs font-mono">
              <div>
                <span className="text-sky-400 font-bold">{p.id}</span> · <span className="text-slate-300">{p.name}</span>
                <div className="text-[10px] text-slate-500">{p.host}:{p.port}</div>
              </div>
              <span className={p.connected ? "text-emerald-400" : "text-red-400"}>
                {p.connected ? "CONNECTED" : "DISCONNECTED"}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-800/80 bg-[#0b111d] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-purple-400" />
          <h3 className="text-sm font-semibold text-slate-100">RBAC USERS</h3>
        </div>
        {user?.role !== "Admin" ? (
          <div className="text-xs font-mono text-slate-500">Admin role required to view user directory.</div>
        ) : (
          <div className="space-y-2">
            {users.map((u) => (
              <div key={u.id} className="flex items-center justify-between bg-slate-950/70 border border-slate-800 rounded px-3 py-2 text-xs font-mono">
                <span className="text-slate-200">{u.username}</span>
                <span className="px-2 py-0.5 rounded bg-slate-800 text-sky-300">{u.role}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
