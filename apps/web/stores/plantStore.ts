import { create } from "zustand";

export interface TelemetryPoint {
  tag_id: string;
  tag_name: string;
  machine_id: string;
  value: number;
  unit: string;
  quality: string;
  timestamp: string;
}

export interface Machine {
  id: string;
  name: string;
  zone_id: string;
  plc_id: string;
  type: string;
  state: "RUNNING" | "STOPPED" | "WARNING" | "FAULT" | "MAINTENANCE" | string;
  faulted?: boolean;
  metrics: Record<string, number>;
  tags?: TelemetryPoint[];
}

export interface Alarm {
  id: string;
  code: string;
  machine_id: string;
  tag_name: string;
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO";
  message: string;
  trigger_value: number;
  threshold: number;
  status: "ACTIVE" | "ACKNOWLEDGED" | "SHELVED" | "CLEARED";
  triggered_at: string;
  acknowledged_by?: string;
}

export interface EventRecord {
  id: string;
  event_type: string;
  machine_id?: string;
  severity: string;
  message: string;
  created_at: string;
}

export interface OEEMetrics {
  total_produced: number;
  accepted: number;
  rejected: number;
  availability: number;
  performance: number;
  quality: number;
  oee: number;
  complete: boolean;
}

interface PlantState {
  user: { username: string; role: "Admin" | "Engineer" | "Operator" } | null;
  machines: Machine[];
  telemetry: Record<string, TelemetryPoint>;
  alarms: Alarm[];
  events: EventRecord[];
  oee: OEEMetrics | null;
  routes: Record<string, number>;
  simStatus: {
    paused: boolean;
    speed: number;
    sim_time_s: number;
    cip_active: boolean;
    cip_phase?: string;
    cip_phase_elapsed_s?: number;
    active_faults: any[];
  } | null;
  selectedMachineId: string | null;
  selectedPart: { kind: "machine" | "pipe" | "zone"; id: string } | null;
  wsConnected: boolean;
  visibleZones: Record<string, boolean>;

  setUser: (user: PlantState["user"]) => void;
  setMachines: (machines: Machine[]) => void;
  upsertTelemetry: (pt: TelemetryPoint) => void;
  setTelemetryMap: (map: Record<string, TelemetryPoint>) => void;
  setAlarms: (alarms: Alarm[]) => void;
  setEvents: (events: EventRecord[]) => void;
  setOEE: (oee: OEEMetrics) => void;
  setSimStatus: (status: any) => void;
  setSelectedMachineId: (id: string | null) => void;
  setSelectedPart: (part: { kind: "machine" | "pipe" | "zone"; id: string } | null) => void;
  setWsConnected: (connected: boolean) => void;
  toggleZone: (zoneId: string) => void;
}

export const usePlantStore = create<PlantState>((set) => ({
  user: null,
  machines: [],
  telemetry: {},
  alarms: [],
  events: [],
  oee: null,
  routes: {},
  simStatus: null,
  selectedMachineId: "M-103",
  selectedPart: { kind: "machine", id: "M-103" },
  wsConnected: false,
  visibleZones: { Z01: true, Z02: true, Z03: true, Z04: true, Z05: true },

  setUser: (user) => set({ user }),
  setMachines: (machines) => set({ machines }),
  upsertTelemetry: (pt) =>
    set((s) => ({
      telemetry: { ...s.telemetry, [pt.tag_name]: pt },
    })),
  setTelemetryMap: (telemetry) => set({ telemetry }),
  setAlarms: (alarms) => set({ alarms }),
  setEvents: (events) => set({ events }),
  setOEE: (oee) => set({ oee }),
  setSimStatus: (simStatus) =>
    set({
      simStatus,
      routes: simStatus?.routes || {},
    }),
  setSelectedMachineId: (selectedMachineId) =>
    set({
      selectedMachineId,
      selectedPart: selectedMachineId ? { kind: "machine", id: selectedMachineId } : null,
    }),
  setSelectedPart: (selectedPart) =>
    set({
      selectedPart,
      selectedMachineId: selectedPart?.kind === "machine" ? selectedPart.id : null,
    }),
  setWsConnected: (wsConnected) => set({ wsConnected }),
  toggleZone: (zoneId) =>
    set((s) => ({
      visibleZones: { ...s.visibleZones, [zoneId]: !s.visibleZones[zoneId] },
    })),
}));
