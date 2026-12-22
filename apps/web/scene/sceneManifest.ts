export interface SceneMachineManifest {
  machine_id: string;
  zone_id: string;
  kind:
    | "pump"
    | "filter"
    | "tank"
    | "phe"
    | "homogenizer"
    | "holding"
    | "valve"
    | "cooler"
    | "filler"
    | "packager"
    | "cip_return";
  position: [number, number, number];
  scale: [number, number, number];
}

export const ZONE_BOUNDS: Record<
  string,
  { name: string; center: [number, number, number]; size: [number, number]; color: string }
> = {
  Z01: { name: "Z01 · RECEPTION", center: [-14, 0, -4], size: [10, 8], color: "#0ea5e9" },
  Z02: { name: "Z02 · PROCESSING", center: [-1, 0, -4], size: [13, 8], color: "#10b981" },
  Z03: { name: "Z03 · COOLING & STORAGE", center: [12, 0, -4], size: [9, 8], color: "#3b82f6" },
  Z04: { name: "Z04 · PACKAGING", center: [12, 0, 7], size: [9, 7], color: "#a855f7" },
  Z05: { name: "Z05 · UTILITIES & CIP", center: [-8, 0, 7], size: [12, 7], color: "#f59e0b" },
};

export const SCENE_MANIFEST: SceneMachineManifest[] = [
  // Z01 Reception
  { machine_id: "M-101", zone_id: "Z01", kind: "pump", position: [-17.5, 0, -4], scale: [1, 1, 1] },
  { machine_id: "M-102", zone_id: "Z01", kind: "filter", position: [-14.5, 0, -4], scale: [1, 1, 1] },
  { machine_id: "M-103", zone_id: "Z01", kind: "tank", position: [-11, 0, -4], scale: [1.15, 1.3, 1.15] },

  // Z02 Processing
  { machine_id: "M-201", zone_id: "Z02", kind: "tank", position: [-6, 0, -4], scale: [0.8, 0.9, 0.8] },
  { machine_id: "M-202", zone_id: "Z02", kind: "phe", position: [-3, 0, -4], scale: [1, 1, 1] },
  { machine_id: "M-203", zone_id: "Z02", kind: "homogenizer", position: [-0.2, 0, -4], scale: [1, 1, 1] },
  { machine_id: "M-204", zone_id: "Z02", kind: "holding", position: [2.5, 0, -4], scale: [1, 1, 1] },
  { machine_id: "M-205", zone_id: "Z02", kind: "valve", position: [4.8, 0, -4], scale: [1, 1, 1] },

  // Z03 Cooling & Storage
  { machine_id: "M-301", zone_id: "Z03", kind: "cooler", position: [9.5, 0, -4], scale: [1, 1, 1] },
  { machine_id: "M-302", zone_id: "Z03", kind: "tank", position: [13.5, 0, -4], scale: [1.2, 1.35, 1.2] },

  // Z04 Packaging
  { machine_id: "M-401", zone_id: "Z04", kind: "filler", position: [13.5, 0, 7], scale: [1, 1, 1] },
  { machine_id: "M-402", zone_id: "Z04", kind: "packager", position: [9.5, 0, 7], scale: [1, 1, 1] },

  // Z05 CIP
  { machine_id: "M-501", zone_id: "Z05", kind: "tank", position: [-12, 0, 7], scale: [0.95, 1.05, 0.95] },
  { machine_id: "M-502", zone_id: "Z05", kind: "pump", position: [-8, 0, 7], scale: [1, 1, 1] },
  { machine_id: "M-503", zone_id: "Z05", kind: "cip_return", position: [-4, 0, 7], scale: [1, 1, 1] },
];

export interface PipeSegment {
  id: string;
  from: [number, number, number];
  to: [number, number, number];
  type: "PRODUCT" | "CIP" | "RETURN";
}

export const PIPE_SEGMENTS: PipeSegment[] = [
  { id: "R-02", from: [-17.5, 0.6, -4], to: [-14.5, 0.6, -4], type: "PRODUCT" },
  { id: "R-03", from: [-14.5, 0.6, -4], to: [-11, 0.6, -4], type: "PRODUCT" },
  { id: "R-04", from: [-11, 0.6, -4], to: [-6, 0.6, -4], type: "PRODUCT" },
  { id: "R-05", from: [-6, 0.6, -4], to: [-3, 0.6, -4], type: "PRODUCT" },
  { id: "R-06", from: [-3, 0.6, -4], to: [-0.2, 0.6, -4], type: "PRODUCT" },
  { id: "R-07", from: [-0.2, 0.6, -4], to: [2.5, 0.6, -4], type: "PRODUCT" },
  { id: "R-08", from: [2.5, 0.6, -4], to: [4.8, 0.6, -4], type: "PRODUCT" },
  { id: "R-09", from: [4.8, 0.6, -4], to: [9.5, 0.6, -4], type: "PRODUCT" },
  { id: "R-10", from: [4.8, 0.3, -2.5], to: [-6, 0.3, -2.5], type: "RETURN" },
  { id: "R-11", from: [9.5, 0.6, -4], to: [13.5, 0.6, -4], type: "PRODUCT" },
  { id: "R-12", from: [13.5, 0.6, -4], to: [13.5, 0.6, 7], type: "PRODUCT" },
  { id: "R-13", from: [13.5, 0.6, 7], to: [9.5, 0.6, 7], type: "PRODUCT" },
  { id: "R-CIP-01", from: [-12, 0.6, 7], to: [-8, 0.6, 7], type: "CIP" },
  { id: "R-CIP-02", from: [-8, 0.6, 7], to: [-4, 0.6, 7], type: "CIP" },
  { id: "R-CIP-03", from: [-4, 0.3, 8.2], to: [-12, 0.3, 8.2], type: "CIP" },
];
