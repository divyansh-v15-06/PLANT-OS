# PLANT//OS — System Architecture Plan

## 1. Architectural Boundaries
PLANT//OS enforces four strict boundaries:
1. **Physics Boundary (`simulator/`, Python):** Owns the 10 Hz simulation clock, directed process graph, mass/energy balance, residence time, production counters, and fault injection state. Exposes an internal HTTP+JSON state/control interface on the internal Docker network (`simulator:8090`).
2. **Control Boundary (`virtual-plc/`, Python):** Runs 5 independent Modbus TCP servers (`PLC-01`..`PLC-05` on ports `5021`–`5025`). Polls/pushes snapshots with the simulator, enforces local interlocks (e.g., high-level tank shutoff, CIP/Product mutual exclusion), and exposes zero-based holding/input registers, coils, and discrete inputs.
3. **Supervisory Boundary (`apps/scada-api/`, Go):** The sole client of the Virtual PLCs and PostgreSQL. Implements Argon2id + JWT authentication, RBAC (`Admin`, `Engineer`, `Operator`), typed command lifecycle with feedback confirmation, deterministic alarm evaluation with hysteresis, 1 Hz historian persistence, audit logging, and 2 Hz WebSocket broadcast (`/ws/v1/plant`).
4. **Presentation Boundary (`apps/web/`, Next.js + Three.js):** Communicates only with `scada-api` via REST and WebSocket. Renders the 3D Digital Twin (React Three Fiber), interactive P&ID Process HMI, Alarm Console, Historian Trends, Fault Lab, and Admin/Audit views.

## 2. Zone & Equipment Topology
- **Z01 Reception (`PLC-01:5021`):** `M-101` Reception Pump → `M-102` Milk Filter → `M-103` Raw Milk Tank
- **Z02 Processing (`PLC-02:5022`):** `M-201` Balance Tank → `M-202` Plate Heat Exchanger → `M-203` Homogenizer → `M-204` Holding Tube → `M-205` Diversion Valve (Accepted → Z03, Diverted → `M-201`)
- **Z03 Cooling & Storage (`PLC-03:5023`):** `M-301` Cooling Unit → `M-302` Processed Milk Tank
- **Z04 Packaging (`PLC-04:5024`):** `M-401` Bottle Filler → `M-402` Capping & Packaging Unit
- **Z05 Utilities & CIP (`PLC-05:5025`):** `M-501` CIP Solution Tank → `M-502` CIP Circulation Pump → CIP Path → `M-503` CIP Return Unit → `M-501`

## 3. Data Flow & Command Lifecycle
- **Telemetry:** Simulator (10 Hz) → Virtual PLC registers (10 Hz) → Go Modbus Poller (2 Hz) → In-memory state + WebSocket broadcast (2 Hz) + PostgreSQL Historian (1 Hz).
- **Commands:** Browser `POST /api/v1/commands` → Go RBAC & validation (`PENDING` → `VALIDATING`) → Modbus Coil/Register write → Virtual PLC interlock check → Simulator actuator update → Go feedback poll confirms state (`EXECUTING` → `SUCCEEDED` / `FAILED` / `TIMED_OUT`) → Audit log + WebSocket event.
