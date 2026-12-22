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

export interface PartDescription {
  title: string;
  role: string;
  engineering: string;
  ifFails: string;
}

export const PART_DESCRIPTIONS: Record<string, PartDescription> = {
  Z01: {
    title: "Zone 01 · Raw Milk Reception",
    role: "Receives cold raw milk from delivery tankers, strains out impurities, and stores it chilled before processing.",
    engineering: "Controlled by PLC-01 (Modbus port 5021). Includes M-101 pump, M-102 filter, and M-103 10,000 L tank.",
    ifFails: "If reception stops or the filter clogs, M-103 drains down and upstream milk supply to processing halts.",
  },
  Z02: {
    title: "Zone 02 · Thermal Processing (HTST)",
    role: "Balances milk flow, heats it to 73.5°C to kill pathogens, homogenizes cream, holds it for 15+ seconds, and checks safety.",
    engineering: "Controlled by PLC-02 (Modbus port 5022). Uses NTU heat-exchanger physics and 0.8x turbulent holding factor.",
    ifFails: "If temperature drops below 72°C, M-205 Diversion Valve loops milk back to M-201 so unsafe milk never reaches bottles.",
  },
  Z03: {
    title: "Zone 03 · Cooling & Finished Storage",
    role: "Rapidly chills hot pasteurized milk down to 4.0°C and stores it in a sanitary tank ready for bottling.",
    engineering: "Controlled by PLC-03 (Modbus port 5023). Includes M-301 Cooling Unit and M-302 12,000 L tank.",
    ifFails: "If cooling fails, warm milk enters M-302 and triggers ALM_M301_TEMP_HIGH.",
  },
  Z04: {
    title: "Zone 04 · Filling & Packaging",
    role: "Pours chilled milk into 1-liter bottles, rejects defective units, caps them, and packs 12 bottles per case.",
    engineering: "Controlled by PLC-04 (Modbus port 5024). Tracks total bottles, rejects, cases, and OEE metrics.",
    ifFails: "A jam in M-402 immediately halts upstream bottle filler M-401 to prevent spills.",
  },
  Z05: {
    title: "Zone 05 · Utilities & CIP Cleaning",
    role: "Prepares hot cleaning solution and circulates it in a 4-phase cycle (Pre-Rinse, Caustic Wash, Rinse, Sanitize).",
    engineering: "Controlled by PLC-05 (Modbus port 5025). Mutually interlocked with M-101 so milk and chemicals never mix.",
    ifFails: "A CIP return fault drops recovery from 96% to 25% and drains M-501.",
  },
  "M-101": {
    title: "M-101 · Reception Transfer Pump",
    role: "Pulls cold raw milk (4.5°C) into the factory. Changing its RPM speed directly controls how fast milk enters.",
    engineering: "Parabolic affinity-law H-Q pump curve (max 1500 RPM, nominal 200 L/min @ 2.5 bar).",
    ifFails: "On PUMP_TRIP, RPM drops to 0, flow halts, and M-103 begins draining.",
  },
  "M-102": {
    title: "M-102 · Milk Filtration Unit",
    role: "Strains particles from raw milk. As it fouls over time, differential pressure (ΔP) rises and flow throttles.",
    engineering: "Clean ΔP = 0.15 bar, Max ΔP = 2.0 bar. Click 'Clean Filter' to reset fouling back to 5%.",
    ifFails: "On FILTER_BLOCKAGE, ΔP spikes > 1.5 bar, raising ALM_M102_DP_HIGH and choking M-101 flow.",
  },
  "M-103": {
    title: "M-103 · Raw Milk Storage Tank",
    role: "A 10,000-liter insulated tank that buffers incoming raw milk and feeds the processing line steadily.",
    engineering: "Mass-balance volume + thermal mixing model. High/Low alarm thresholds at 90% and 10%.",
    ifFails: "Exceeding 90% triggers ALM_M103_LEVEL_HIGH; warming above 7°C triggers ALM_M103_TEMP_HIGH.",
  },
  "M-201": {
    title: "M-201 · Balance Tank",
    role: "A 1,000-liter constant-head tank feeding the pasteurizer and receiving diverted milk from M-205.",
    engineering: "Prevents air from entering the heat exchanger and absorbs flow swings.",
    ifFails: "Dropping below 15% triggers ALM_M201_LEVEL_LOW and starves downstream heating.",
  },
  "M-202": {
    title: "M-202 · Plate Heat Exchanger",
    role: "Heats milk from ~5°C to 73.5°C using hot medium plates to simulate HTST pasteurization.",
    engineering: "NTU-Effectiveness thermal model (UA = 18 kW/K, milk cp = 3.93 kJ/kg·K).",
    ifFails: "On HEATING_LOSS, outlet temperature drops toward inlet+2°C, triggering diversion at M-205.",
  },
  "M-203": {
    title: "M-203 · Homogenizer",
    role: "Forces hot milk through a narrow gap at 180 bar so fat globules disperse evenly and cream doesn't separate.",
    engineering: "High-pressure positive-displacement stage (setpoint 180 bar, max 250 bar).",
    ifFails: "Stops pressurizing if upstream milk flow drops to zero.",
  },
  "M-204": {
    title: "M-204 · Holding Tube",
    role: "Holds heated milk at ≥72.0°C for at least 15 seconds to ensure thermal treatment is complete.",
    engineering: "48 L effective volume with 0.8x turbulent fastest-particle residence factor.",
    ifFails: "If outlet temp < 72.0°C, raises CRITICAL alarm ALM_M204_TEMP_LOW.",
  },
  "M-205": {
    title: "M-205 · Diversion Valve",
    role: "Automatic food-safety gate! Sends milk forward to Cooling (M-301) if safe, or diverts back to M-201 if under-heated.",
    engineering: "1.5 s actuator travel time. 100% = Forward (R-09), 0% = Divert (R-10).",
    ifFails: "On VALVE_STUCK, the valve freezes at its last position and cannot switch routes.",
  },
  "M-301": {
    title: "M-301 · Cooling Unit",
    role: "Chills pasteurized milk from ~73°C back down to 4.0°C using chilled coolant.",
    engineering: "Lumped thermal cooling stage (UA = 22 kW/K, target 4.0°C).",
    ifFails: "On COOLING_LOSS, milk stays hot and raises ALM_M301_TEMP_HIGH.",
  },
  "M-302": {
    title: "M-302 · Processed Milk Storage Tank",
    role: "A 12,000-liter sanitary tank holding finished, chilled milk ready for bottle filling.",
    engineering: "Mass-balance + thermal mixing. High/Low thresholds at 90% / 10%.",
    ifFails: "Filling above 90% triggers ALM_M302_LEVEL_HIGH.",
  },
  "M-401": {
    title: "M-401 · Bottle Filling Machine",
    role: "Fills 1-liter bottles at up to 120 bottles/minute and counts accepted vs. rejected bottles.",
    engineering: "0.5 s cycle time per 1.0 L bottle; stops automatically if M-402 jams or M-302 is empty.",
    ifFails: "Stops filling immediately when downstream packager jams.",
  },
  "M-402": {
    title: "M-402 · Capping & Packaging Unit",
    role: "Caps filled bottles and packs every 12 bottles into a finished cardboard case.",
    engineering: "12 bottles/case. Feeds OEE completed-unit metrics.",
    ifFails: "On PACKAGING_JAM, raises ALM_M402_JAM and halts M-401.",
  },
  "M-501": {
    title: "M-501 · CIP Solution Tank",
    role: "Stores 3,000 L of hot cleaning solution (70°C) for the automated Cleaning-In-Place circuit.",
    engineering: "Heats automatically to match the active CIP phase target temperature.",
    ifFails: "Temp < 55°C triggers ALM_M501_TEMP_LOW.",
  },
  "M-502": {
    title: "M-502 · CIP Circulation Pump",
    role: "Pumps cleaning solution through Zone 05. Interlocked so it cannot start while milk pump M-101 is running.",
    engineering: "Nominal 220 L/min @ 3.0 bar, max 1600 RPM.",
    ifFails: "Cannot run simultaneously with product reception (safety interlock).",
  },
  "M-503": {
    title: "M-503 · CIP Return Unit",
    role: "Returns used cleaning solution back to M-501 and measures return flow, temperature, and conductivity (mS/cm).",
    engineering: "Tracks chemical conductivity across Pre-Rinse, Caustic Wash, Rinse, and Sanitize.",
    ifFails: "On CIP_RETURN_FAULT, return recovery drops from 96% to 25%.",
  },
  "R-02": { title: "Pipe R-02 (M-101 → M-102)", role: "Carries pressurized raw milk from the Reception Pump into the Milk Filter.", engineering: "PRODUCT route · 250 L/min max capacity.", ifFails: "Zero flow if M-101 stops or trips." },
  "R-03": { title: "Pipe R-03 (M-102 → M-103)", role: "Carries filtered raw milk into the 10,000 L Raw Milk Storage Tank.", engineering: "PRODUCT route · 250 L/min max capacity.", ifFails: "Throttled if M-102 filter clogs." },
  "R-04": { title: "Pipe R-04 (M-103 → M-201)", role: "Feeds raw milk from Zone 01 storage into Zone 02 Balance Tank.", engineering: "PRODUCT route · 200 L/min max capacity.", ifFails: "Closes during CIP cleaning." },
  "R-05": { title: "Pipe R-05 (M-201 → M-202)", role: "Feeds milk from the Balance Tank into the Plate Heat Exchanger.", engineering: "PRODUCT route · 200 L/min max capacity.", ifFails: "Stops if M-201 runs dry." },
  "R-06": { title: "Pipe R-06 (M-202 → M-203)", role: "Carries heated milk (~73.5°C) into the Homogenizer.", engineering: "PRODUCT route · 200 L/min max capacity.", ifFails: "Cold milk passes if M-202 loses heating." },
  "R-07": { title: "Pipe R-07 (M-203 → M-204)", role: "Carries homogenized milk into the Holding Tube.", engineering: "PRODUCT route · 200 L/min max capacity.", ifFails: "Flow depends on upstream processing demand." },
  "R-08": { title: "Pipe R-08 (M-204 → M-205)", role: "Delivers held milk to the Diversion Valve safety check.", engineering: "PRODUCT route · 200 L/min max capacity.", ifFails: "Carries under-heated milk if M-202 fails." },
  "R-09": { title: "Pipe R-09 (M-205 → M-301 · Forward)", role: "Accepted product path! Carries properly pasteurized milk to the Cooling Unit.", engineering: "PRODUCT route · Active only when M-205 is Forward (≥72°C).", ifFails: "Drops to 0 L/min whenever M-205 diverts." },
  "R-10": { title: "Pipe R-10 (M-205 → M-201 · Divert Return)", role: "Safety return loop! Sends under-heated milk back to M-201 for re-heating.", engineering: "RETURN route · Glows amber when active.", ifFails: "Normal flow is 0 L/min when pasteurization is healthy." },
  "R-11": { title: "Pipe R-11 (M-301 → M-302)", role: "Carries chilled 4°C milk into the Processed Milk Storage Tank.", engineering: "PRODUCT route · 200 L/min max capacity.", ifFails: "Zero flow during diversion." },
  "R-12": { title: "Pipe R-12 (M-302 → M-401)", role: "Feeds finished chilled milk to the Bottle Filling Machine.", engineering: "PRODUCT route · 180 L/min max capacity.", ifFails: "Stops if M-402 jams or M-401 stops." },
  "R-13": { title: "Pipe R-13 (M-401 → M-402)", role: "Conveys filled bottles from the Filler to the Capping & Packaging Unit.", engineering: "PRODUCT route · 180 L/min equivalent.", ifFails: "Stops on PACKAGING_JAM." },
  "R-CIP-01": { title: "Pipe R-CIP-01 (M-501 → M-502)", role: "Draws hot cleaning solution from the CIP Tank to the CIP Pump.", engineering: "CIP route · Isolated from all milk pipes.", ifFails: "Active only during CIP Cleaning." },
  "R-CIP-02": { title: "Pipe R-CIP-02 (M-502 → M-503)", role: "Circulates cleaning solution through the CIP loop to the Return Unit.", engineering: "CIP route · Glows sky-blue when CIP is active.", ifFails: "Blocked if M-101 milk pump is running." },
  "R-CIP-03": { title: "Pipe R-CIP-03 (M-503 → M-501)", role: "Returns recovered cleaning solution back to the CIP Tank.", engineering: "CIP route · 96% nominal recovery.", ifFails: "Drops to 25% on CIP_RETURN_FAULT." },
};
