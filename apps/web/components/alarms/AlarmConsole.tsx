"use client";

import React from "react";
import { apiFetch } from "@/lib/api";
import { usePlantStore } from "@/stores/plantStore";
import { Bell, CheckCircle2, Clock } from "lucide-react";

const SEV_STYLE: Record<string, string> = {
  CRITICAL: "bg-red-500/20 text-red-300 border-red-500/50",
  HIGH: "bg-orange-500/20 text-orange-300 border-orange-500/50",
  MEDIUM: "bg-amber-500/20 text-amber-300 border-amber-500/50",
  LOW: "bg-sky-500/20 text-sky-300 border-sky-500/50",
  INFO: "bg-slate-700/40 text-slate-300 border-slate-600",
};

export function AlarmConsole() {
  const alarms = usePlantStore((s) => s.alarms);
  const user = usePlantStore((s) => s.user);
  const setAlarms = usePlantStore((s) => s.setAlarms);

  const ack = async (id: string) => {
    await apiFetch(`/api/v1/alarms/${id}/acknowledge`, { method: "POST" });
    const updated = await apiFetch<any[]>("/api/v1/alarms");
    setAlarms(updated);
  };

  const shelve = async (id: string) => {
    await apiFetch(`/api/v1/alarms/${id}/shelve`, {
      method: "POST",
      body: JSON.stringify({ minutes: 15 }),
    });
    const updated = await apiFetch<any[]>("/api/v1/alarms");
    setAlarms(updated);
  };

  return (
    <div className="rounded-xl border border-slate-800/80 bg-[#0b111d] p-5">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-amber-400" />
          <h2 className="text-sm font-semibold tracking-wide text-slate-100">ALARM CONSOLE</h2>
        </div>
        <span className="text-xs font-mono text-slate-400">
          {alarms.filter((a) => a.status === "ACTIVE").length} UNACKNOWLEDGED
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400 font-mono">
              <th className="py-2 pr-3">SEVERITY</th>
              <th className="py-2 pr-3">MACHINE</th>
              <th className="py-2 pr-3">CODE</th>
              <th className="py-2 pr-3">MESSAGE</th>
              <th className="py-2 pr-3">STATUS</th>
              <th className="py-2 pr-3">TRIGGERED</th>
              <th className="py-2 text-right">ACTIONS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {alarms.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-500 font-mono">
                  No alarms recorded — plant operating within configured thresholds.
                </td>
              </tr>
            ) : (
              alarms.map((a) => (
                <tr key={a.id} className="hover:bg-slate-900/50">
                  <td className="py-2.5 pr-3">
                    <span className={`px-2 py-0.5 rounded border font-mono text-[10px] ${SEV_STYLE[a.severity] || SEV_STYLE.INFO}`}>
                      {a.severity}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-sky-400">{a.machine_id}</td>
                  <td className="py-2.5 pr-3 font-mono text-slate-200">{a.code}</td>
                  <td className="py-2.5 pr-3 text-slate-300">{a.message}</td>
                  <td className="py-2.5 pr-3 font-mono">{a.status}</td>
                  <td className="py-2.5 pr-3 font-mono text-slate-400 tabular-nums">
                    {new Date(a.triggered_at).toLocaleTimeString()}
                  </td>
                  <td className="py-2.5 text-right space-x-1.5">
                    {a.status === "ACTIVE" && (
                      <button
                        onClick={() => ack(a.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-sky-600/80 hover:bg-sky-500 text-white text-[11px]"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Ack
                      </button>
                    )}
                    {(user?.role === "Engineer" || user?.role === "Admin") && a.status !== "CLEARED" && a.status !== "SHELVED" && (
                      <button
                        onClick={() => shelve(a.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 text-[11px]"
                      >
                        <Clock className="w-3 h-3" /> Shelve 15m
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
