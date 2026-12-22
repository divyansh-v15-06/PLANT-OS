"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { apiFetch, WS_BASE } from "@/lib/api";
import { usePlantStore } from "@/stores/plantStore";
import { ProcessHMI } from "@/components/hmi/ProcessHMI";
import { MachineDetailDrawer } from "@/components/dashboard/MachineDetailDrawer";
import { AlarmConsole } from "@/components/alarms/AlarmConsole";
import {
  AdminPanel,
  CIPPanel,
  EventsAndAuditPanel,
  FaultLabPanel,
  HistorianPanel,
  ProductionOEEPanel,
} from "@/components/dashboard/OperationsPanels";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Box,
  Cpu,
  Droplets,
  Factory,
  FlaskConical,
  GraduationCap,
  LogOut,
  Server,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { TutorialTour, NavTab } from "@/components/tutorial/TutorialTour";

const PlantTwinCanvas = dynamic(
  () => import("@/components/digital-twin/PlantTwinCanvas").then((m) => m.PlantTwinCanvas),
  { ssr: false }
);

export default function PlantOSPage() {
  const user = usePlantStore((s) => s.user);
  const setUser = usePlantStore((s) => s.setUser);
  const machines = usePlantStore((s) => s.machines);
  const alarms = usePlantStore((s) => s.alarms);
  const simStatus = usePlantStore((s) => s.simStatus);
  const wsConnected = usePlantStore((s) => s.wsConnected);

  const [tab, setTab] = useState<NavTab>("twin");
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [username, setUsername] = useState("engineer");
  const [password, setPassword] = useState("engineer123!");
  const [loginErr, setLoginErr] = useState<string | null>(null);

  const loginWithCreds = async (u: string, p: string, openTutorial = false) => {
    setLoginErr(null);
    try {
      const res = await apiFetch<{ access_token: string; user: { username: string; role: any } }>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ username: u, password: p }),
      });
      localStorage.setItem("plant_os_token", res.access_token);
      setUser(res.user);
      if (openTutorial) {
        setTab("twin");
        setTutorialOpen(true);
      }
    } catch (err: any) {
      setLoginErr(err.message);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    await loginWithCreds(username, password, false);
  };

  const logout = () => {
    localStorage.removeItem("plant_os_token");
    setUser(null);
  };

  useEffect(() => {
    if (!user) return;
    const store = usePlantStore.getState();

    const loadAll = async () => {
      try {
        const [mList, aList, eList, oeeData, simData, latestTel] = await Promise.all([
          apiFetch<any[]>("/api/v1/machines"),
          apiFetch<any[]>("/api/v1/alarms"),
          apiFetch<any[]>("/api/v1/events"),
          apiFetch<any>("/api/v1/production/oee"),
          apiFetch<any>("/api/v1/simulation/status").catch(() => null),
          apiFetch<Record<string, any>>("/api/v1/telemetry/latest"),
        ]);
        store.setMachines(mList);
        store.setAlarms(aList);
        store.setEvents(eList);
        store.setOEE(oeeData);
        if (simData) store.setSimStatus(simData);
        store.setTelemetryMap(latestTel);
      } catch {}
    };

    loadAll();
    const timer = setInterval(loadAll, 1500);

    const token = localStorage.getItem("plant_os_token");
    const ws = new WebSocket(`${WS_BASE}/ws/v1/plant?token=${encodeURIComponent(token || "")}`);
    ws.onopen = () => store.setWsConnected(true);
    ws.onclose = () => store.setWsConnected(false);
    ws.onmessage = (evt) => {
      try {
        const env = JSON.parse(evt.data);
        if (env.type === "telemetry.update" && env.data) {
          store.upsertTelemetry(env.data);
        }
      } catch {}
    };

    return () => {
      clearInterval(timer);
      ws.close();
    };
  }, [user]);

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#06090f] px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0b111d] p-8 shadow-2xl">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/40 flex items-center justify-center">
              <Factory className="w-5 h-5 text-sky-400" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white">PLANT//OS</h1>
              <p className="text-xs font-mono text-slate-400">DAIRY SCADA & 3D DIGITAL TWIN</p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="text-xs font-mono text-slate-400 block mb-1">USERNAME</label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="text-xs font-mono text-slate-400 block mb-1">PASSWORD</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
              />
            </div>
            {loginErr && <div className="text-xs font-mono text-red-400">{loginErr}</div>}
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-sm font-semibold text-white transition"
            >
              Sign In to Control Room
            </button>
            <button
              type="button"
              onClick={() => loginWithCreds("engineer", "engineer123!", true)}
              className="w-full py-2.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/50 text-sm font-semibold text-emerald-300 inline-flex items-center justify-center gap-2 transition"
            >
              <GraduationCap className="w-4 h-4" />
              Start Guided Tutorial (Newbie Mode)
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-800/80 text-[11px] font-mono text-slate-500 space-y-1">
            <div>DEV ACCOUNTS: admin / engineer / operator</div>
            <div>PASSWORDS: &lt;role&gt;123! · EDUCATIONAL SIMULATION ONLY</div>
          </div>
        </div>
      </div>
    );
  }

  const activeAlarms = alarms.filter((a) => a.status === "ACTIVE" || a.status === "ACKNOWLEDGED");

  const navItems: { id: NavTab; label: string; icon: React.ReactNode }[] = [
    { id: "twin", label: "3D Digital Twin", icon: <Box className="w-4 h-4" /> },
    { id: "hmi", label: "Process HMI", icon: <Cpu className="w-4 h-4" /> },
    { id: "overview", label: "Plant Overview", icon: <Factory className="w-4 h-4" /> },
    { id: "alarms", label: `Alarms (${activeAlarms.length})`, icon: <AlertTriangle className="w-4 h-4" /> },
    { id: "historian", label: "Historian", icon: <BarChart3 className="w-4 h-4" /> },
    { id: "production", label: "Production & OEE", icon: <Activity className="w-4 h-4" /> },
    { id: "cip", label: "CIP Cleaning", icon: <Droplets className="w-4 h-4" /> },
    { id: "faultlab", label: "Fault Lab & Sim", icon: <FlaskConical className="w-4 h-4" /> },
    { id: "audit", label: "Events & Audit", icon: <Terminal className="w-4 h-4" /> },
    { id: "admin", label: "Admin & PLCs", icon: <Server className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#06090f]">
      {/* Top Supervisory Bar */}
      <header className="h-14 border-b border-slate-800/80 bg-[#0b111d]/95 backdrop-blur px-4 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Factory className="w-5 h-5 text-sky-400" />
            <span className="font-bold tracking-wider text-sm text-white">PLANT//OS</span>
          </div>
          <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-slate-900 border border-slate-800 text-slate-300">
            <span className={`w-2 h-2 rounded-full ${wsConnected ? "bg-emerald-400" : "bg-amber-400"}`} />
            {wsConnected ? "LIVE WS 2Hz" : "POLLING"}
          </span>
          <span className="hidden sm:inline text-[11px] font-mono text-slate-400">
            SIM: {simStatus?.paused ? "PAUSED" : `${simStatus?.speed ?? 1}x`} · T+{(simStatus?.sim_time_s ?? 0).toFixed(1)}s
          </span>
          {simStatus?.cip_active && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500/20 border border-sky-500/40 text-sky-300 text-[11px] font-mono">
              <Droplets className="w-3 h-3" /> CIP ACTIVE
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setTutorialOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-xs font-mono text-sky-300 transition"
          >
            <GraduationCap className="w-3.5 h-3.5" />
            Tutorial
          </button>
          <span className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-300 bg-slate-900 border border-slate-800 px-2.5 py-1 rounded-md">
            <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
            {user.username} · {user.role}
          </span>
          <button
            onClick={logout}
            className="p-1.5 rounded-lg border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700 transition"
            title="Logout"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col lg:flex-row">
        {/* Sidebar Navigation */}
        <aside className="lg:w-56 border-b lg:border-b-0 lg:border-r border-slate-800/80 bg-[#0b111d]/60 p-3 flex lg:flex-col gap-1 overflow-x-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition ${
                tab === item.id
                  ? "bg-sky-500/15 text-sky-300 border border-sky-500/40"
                  : "text-slate-400 hover:text-slate-100 hover:bg-slate-900/60 border border-transparent"
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </aside>

        {/* Main Workspace */}
        <main className="flex-1 p-4 lg:p-6 space-y-5 overflow-y-auto">
          {tab === "twin" && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              <div className="xl:col-span-8">
                <PlantTwinCanvas />
              </div>
              <div className="xl:col-span-4">
                <MachineDetailDrawer />
              </div>
            </div>
          )}

          {tab === "hmi" && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              <div className="xl:col-span-8">
                <ProcessHMI />
              </div>
              <div className="xl:col-span-4">
                <MachineDetailDrawer />
              </div>
            </div>
          )}

          {tab === "overview" && (
            <div className="space-y-5">
              <ProductionOEEPanel />
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <div className="xl:col-span-8">
                  <ProcessHMI />
                </div>
                <div className="xl:col-span-4">
                  <MachineDetailDrawer />
                </div>
              </div>
              <AlarmConsole />
            </div>
          )}

          {tab === "alarms" && <AlarmConsole />}
          {tab === "historian" && <HistorianPanel />}
          {tab === "production" && <ProductionOEEPanel />}
          {tab === "cip" && <CIPPanel />}
          {tab === "faultlab" && <FaultLabPanel />}
          {tab === "audit" && <EventsAndAuditPanel />}
          {tab === "admin" && <AdminPanel />}
        </main>
      </div>
      <TutorialTour open={tutorialOpen} onClose={() => setTutorialOpen(false)} onNavigate={setTab} />
    </div>
  );
}
